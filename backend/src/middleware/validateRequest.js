import { validationResult } from 'express-validator';

export function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }
  return res.status(400).json({
    success: false,
    code: 'VALIDATION_ERROR',
    message: errors.array()[0]?.msg || 'Invalid request input.',
    errors: errors.array().map((e) => ({
      field: e.path,
      message: e.msg
    }))
  });
}
