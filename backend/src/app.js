import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/errors.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import shareRoutes from './routes/shareRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

function getDatabaseStatus() {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'disconnected';
  }
}

function requireDatabaseConnection(req, res, next) {
  if (mongoose.connection.readyState === 1) {
    return next();
  }
  return res.status(503).json({
    success: false,
    code: 'DATABASE_UNAVAILABLE',
    message: 'Database connection is initializing. Please retry in a few seconds.'
  });
}

export function createApp() {
  const app = express();

  // Respect X-Forwarded-* headers behind Render / reverse proxies
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no Origin header (e.g. curl, Supertest, server-to-server)
        if (!origin) return callback(null, true);
        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (env.corsOrigins.includes(normalizedOrigin)) return callback(null, true);
        return callback(new AppError(`Origin ${origin} not allowed by CORS policy.`, 403, 'CORS_REJECTED'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization']
    })
  );

  // Register lightweight health endpoints BEFORE rate limiting and DB guards
  app.get('/api/health', (req, res) => {
    res.status(200).json({
      success: true,
      service: 'TrustVault API',
      status: 'healthy',
      database: getDatabaseStatus(),
      environment: env.nodeEnv,
      timestamp: new Date().toISOString()
    });
  });

  app.get('/', (req, res) => {
    res.status(200).json({
      success: true,
      service: 'TrustVault API',
      health: '/api/health'
    });
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter);
  app.use('/api', requireDatabaseConnection);

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/shares', shareRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
