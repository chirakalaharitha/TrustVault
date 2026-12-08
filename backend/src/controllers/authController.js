import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { RevokedToken } from '../models/RevokedToken.js';
import { recordAuditEvent } from '../services/auditService.js';
import { AppError } from '../utils/errors.js';

function issueAuthSession(user, res) {
  const jti = uuidv4();
  const token = jwt.sign(
    {
      sub: user._id.toString(),
      jti,
      tokenVersion: user.tokenVersion
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  res.cookie(env.cookieName, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    maxAge: 24 * 60 * 60 * 1000,
    path: '/'
  });

  return token;
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return next(new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS'));
    }

    const passwordHash = await bcrypt.hash(password, env.bcryptRounds);

    // Role is ALWAYS hardcoded to 'User' on registration to prevent privilege escalation
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'User'
    });

    const token = issueAuthSession(user, res);

    await recordAuditEvent({
      actorId: user._id,
      action: 'LOGIN',
      metadata: {
        event: 'REGISTER_AND_LOGIN',
        ip: req.ip,
        userAgent: req.get('user-agent') || ''
      }
    });

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      user: user.toSafeJSON(),
      token
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      await recordAuditEvent({
        actorId: null,
        action: 'FAILED_ACCESS_ATTEMPT',
        metadata: {
          reason: 'INVALID_CREDENTIALS_UNKNOWN_EMAIL',
          attemptedEmail: normalizedEmail,
          ip: req.ip,
          userAgent: req.get('user-agent') || ''
        }
      });
      return next(new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS'));
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      await recordAuditEvent({
        actorId: user._id,
        action: 'FAILED_ACCESS_ATTEMPT',
        metadata: {
          reason: 'INVALID_PASSWORD',
          ip: req.ip,
          userAgent: req.get('user-agent') || ''
        }
      });
      return next(new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS'));
    }

    const token = issueAuthSession(user, res);

    await recordAuditEvent({
      actorId: user._id,
      action: 'LOGIN',
      metadata: {
        event: 'LOGIN',
        ip: req.ip,
        userAgent: req.get('user-agent') || ''
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      user: user.toSafeJSON(),
      token
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    if (req.authToken?.jti && req.user?._id) {
      await RevokedToken.updateOne(
        { jti: req.authToken.jti },
        {
          $setOnInsert: {
            jti: req.authToken.jti,
            userId: req.user._id,
            expiresAt: req.authToken.exp
          }
        },
        { upsert: true }
      );

      await recordAuditEvent({
        actorId: req.user._id,
        action: 'LOGOUT',
        metadata: {
          ip: req.ip,
          userAgent: req.get('user-agent') || ''
        }
      });
    }

    res.clearCookie(env.cookieName, {
      httpOnly: true,
      secure: env.cookieSecure,
      sameSite: env.cookieSameSite,
      path: '/'
    });

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.'
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    user: req.user.toSafeJSON()
  });
}

export async function updateProfile(req, res, next) {
  try {
    // Strictly whitelist only 'name'; ignore any client-supplied 'role', '_id', or 'tokenVersion'
    const nextName = req.body.name.trim();
    const previousName = req.user.name;

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name: nextName } },
      { new: true, runValidators: true }
    );

    await recordAuditEvent({
      actorId: req.user._id,
      action: 'PROFILE_UPDATE',
      metadata: {
        event: 'NAME_UPDATED',
        previousName,
        newName: nextName,
        ip: req.ip,
        userAgent: req.get('user-agent') || ''
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: updatedUser.toSafeJSON()
    });
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userWithHash = await User.findById(req.user._id).select('+passwordHash');

    const matches = await bcrypt.compare(currentPassword, userWithHash.passwordHash);
    if (!matches) {
      await recordAuditEvent({
        actorId: req.user._id,
        action: 'FAILED_ACCESS_ATTEMPT',
        metadata: {
          reason: 'INVALID_CURRENT_PASSWORD_ON_CHANGE',
          ip: req.ip,
          userAgent: req.get('user-agent') || ''
        }
      });
      return next(new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD'));
    }

    const newHash = await bcrypt.hash(newPassword, env.bcryptRounds);
    // Increment tokenVersion so all prior JWT sessions are immediately invalidated
    userWithHash.passwordHash = newHash;
    userWithHash.tokenVersion += 1;
    await userWithHash.save();

    if (req.authToken?.jti) {
      await RevokedToken.updateOne(
        { jti: req.authToken.jti },
        {
          $setOnInsert: {
            jti: req.authToken.jti,
            userId: req.user._id,
            expiresAt: req.authToken.exp
          }
        },
        { upsert: true }
      );
    }

    const freshToken = issueAuthSession(userWithHash, res);

    await recordAuditEvent({
      actorId: req.user._id,
      action: 'PROFILE_UPDATE',
      metadata: {
        event: 'PASSWORD_CHANGED_SESSIONS_ROTATED',
        ip: req.ip,
        userAgent: req.get('user-agent') || ''
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Password updated and previous sessions invalidated.',
      user: userWithHash.toSafeJSON(),
      token: freshToken
    });
  } catch (err) {
    return next(err);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function searchUsersByEmail(req, res, next) {
  try {
    const q = String(req.query.email || '').trim().toLowerCase();
    const safeRegex = new RegExp(escapeRegex(q), 'i');

    const users = await User.find({
      email: safeRegex,
      _id: { $ne: req.user._id }
    })
      .select('name email role')
      .limit(10)
      .lean();

    return res.status(200).json({
      success: true,
      users: users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email
      }))
    });
  } catch (err) {
    return next(err);
  }
}
