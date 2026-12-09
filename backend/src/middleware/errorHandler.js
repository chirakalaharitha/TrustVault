import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found.`
  });
}

export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_IDENTIFIER',
      message: 'Malformed resource identifier.'
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_RESOURCE',
      message: 'A conflicting record already exists.'
    });
  }

  if (statusCode >= 500 && !env.isTest) {
    const safeMsg = (err?.message || String(err)).replace(
      /mongodb(\+srv)?:\/\/[^@\s]+@/gi,
      'mongodb$1://<redacted>@'
    );
    console.error('[TrustVault Error]', safeMsg);
  }

  return res.status(statusCode).json({
    success: false,
    code,
    message: statusCode >= 500 && env.isProd ? 'An unexpected internal error occurred.' : err.message
  });
}
