import { body, param } from 'express-validator';

export const createShareValidator = [
  body('documentId')
    .trim()
    .notEmpty()
    .withMessage('documentId is required.')
    .isUUID(4)
    .withMessage('Invalid documentId format.'),
  body('recipientId')
    .optional({ nullable: true })
    .isMongoId()
    .withMessage('Invalid recipientId format.'),
  body('recipientEmail')
    .optional({ nullable: true })
    .trim()
    .isEmail()
    .withMessage('Invalid recipientEmail format.')
    .normalizeEmail(),
  body('permission')
    .trim()
    .isIn(['VIEW', 'DOWNLOAD'])
    .withMessage('Permission must be either VIEW or DOWNLOAD.')
];

export const updateShareValidator = [
  param('id').isUUID(4).withMessage('Invalid share ID format.'),
  body('permission')
    .trim()
    .isIn(['VIEW', 'DOWNLOAD'])
    .withMessage('Permission must be either VIEW or DOWNLOAD.')
];

export const shareIdParamValidator = [
  param('id').isUUID(4).withMessage('Invalid share ID format.')
];
