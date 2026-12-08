import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const maxBytes = env.maxFileSizeMb * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxBytes,
    files: 1
  }
});

export function uploadSingleDocument(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `File exceeds the maximum allowed size of ${env.maxFileSizeMb} MB.`,
            413,
            'FILE_TOO_LARGE'
          )
        );
      }
      return next(new AppError(`Upload error: ${err.message}`, 400, 'UPLOAD_ERROR'));
    }
    return next(err);
  });
}
