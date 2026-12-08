import { query } from 'express-validator';

export const userSearchValidator = [
  query('email')
    .trim()
    .notEmpty()
    .withMessage('Search email query is required.')
    .isLength({ min: 2, max: 100 })
    .withMessage('Search query must be between 2 and 100 characters.')
];
