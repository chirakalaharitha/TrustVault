import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { RevokedToken } from '../models/RevokedToken.js';
import { AppError } from '../utils/errors.js';

function extractToken(req) {
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHENTICATED'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'));
    }

    if (!decoded || !decoded.sub || !decoded.jti) {
      return next(new AppError('Malformed authentication token.', 401, 'INVALID_TOKEN'));
    }

    // Server-side token revocation check (immediate logout enforcement)
    const revoked = await RevokedToken.findOne({ jti: decoded.jti }).lean();
    if (revoked) {
      return next(new AppError('Session has been revoked. Please log in again.', 401, 'TOKEN_REVOKED'));
    }

    // Always derive user identity and role from the database, never from JWT claims alone
    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError('User account no longer exists.', 401, 'USER_NOT_FOUND'));
    }

    if (typeof decoded.tokenVersion === 'number' && decoded.tokenVersion !== user.tokenVersion) {
      return next(new AppError('Session invalidated. Please log in again.', 401, 'SESSION_INVALIDATED'));
    }

    req.user = user;
    req.authToken = {
      jti: decoded.jti,
      exp: decoded.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 24 * 60 * 60 * 1000)
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHENTICATED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden. Insufficient privileges.', 403, 'FORBIDDEN_ROLE'));
    }
    return next();
  };
}
