import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');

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
  const hasFrontendDist = !env.isTest && fs.existsSync(path.join(frontendDistPath, 'index.html'));

  // Respect X-Forwarded-* headers behind Render / reverse proxies
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'img-src': ["'self'", 'data:', 'blob:'],
          'frame-src': ["'self'", 'blob:'],
          'connect-src': ["'self'", 'https://trustvault-api-bof7.onrender.com']
        }
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) {
        return callback(null, { origin: false });
      }

      const normalizedOrigin = origin.replace(/\/+$/, '');
      const host = req.get('host');
      const sameOrigin = host ? `${req.protocol}://${host}` : '';

      if (normalizedOrigin === sameOrigin || env.corsOrigins.includes(normalizedOrigin)) {
        return callback(null, {
          origin: true,
          credentials: true,
          methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization']
        });
      }

      return callback(new AppError(`Origin ${origin} not allowed by CORS policy.`, 403, 'CORS_REJECTED'));
    })
  );

  // Register lightweight health endpoint BEFORE rate limiting and DB guards
  app.get('/api/health', (req, res) => {
    res.status(200).json({
      success: true,
      service: 'TrustVault API',
      status: 'healthy',
      database: getDatabaseStatus(),
      environment: env.nodeEnv,
      frontendServed: hasFrontendDist,
      timestamp: new Date().toISOString()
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

  // Ensure unmatched /api/* routes always return JSON 404 rather than HTML SPA fallback
  app.use('/api', notFoundHandler);

  if (hasFrontendDist) {
    app.use(
      express.static(frontendDistPath, {
        maxAge: '1d',
        index: false
      })
    );

    // React Router SPA fallback for all non-API GET routes
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(frontendDistPath, 'index.html'));
    });
  } else {
    app.get('/', (req, res) => {
      res.status(200).json({
        success: true,
        service: 'TrustVault API',
        health: '/api/health'
      });
    });

    app.use(notFoundHandler);
  }

  app.use(errorHandler);

  return app;
}
