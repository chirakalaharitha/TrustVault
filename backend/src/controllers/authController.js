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
