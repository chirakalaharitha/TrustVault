import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env if present, then root .env as fallback
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function cleanEnvStr(val, fallback = '') {
  return (val || fallback).trim().replace(/^['"]|['"]$/g, '');
}

const resolvedStorageProvider = cleanEnvStr(
  process.env.STORAGE_PROVIDER,
  isTest ? 'local_private' : 'cloudinary'
);
const cloudinaryCloudName = cleanEnvStr(process.env.CLOUDINARY_CLOUD_NAME);
const cloudinaryApiKey = cleanEnvStr(process.env.CLOUDINARY_API_KEY);
const cloudinaryApiSecret = cleanEnvStr(process.env.CLOUDINARY_API_SECRET);
const rawJwtSecret = cleanEnvStr(process.env.JWT_SECRET);

if (isProd && (!rawJwtSecret || rawJwtSecret.length < 32)) {
  throw new Error('FATAL: JWT_SECRET must be at least 32 characters in production.');
}

if (isProd && resolvedStorageProvider !== 'cloudinary') {
  throw new Error('FATAL: Production deployments must use STORAGE_PROVIDER=cloudinary.');
}
if (isProd && (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret)) {
  throw new Error(
    'FATAL: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required in production.'
  );
}

const parseOrigins = (raw) => {
  if (!raw) {
    return isProd ? ['https://trustvault-sepia-chi.vercel.app'] : ['http://localhost:5173'];
  }
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

const rawSameSite = (process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax')).trim().toLowerCase();
const cookieSameSite = ['lax', 'strict', 'none'].includes(rawSameSite) ? rawSameSite : isProd ? 'none' : 'lax';
const cookieSecure = process.env.COOKIE_SECURE === 'true' || isProd || cookieSameSite === 'none';

export function normalizeMongoUri(raw) {
  const trimmed = (raw || '').trim().replace(/^['"]|['"]$/g, '');
  if (!trimmed) return '';
  const match = trimmed.match(/^(mongodb(?:\+srv)?:\/\/)([^/?#]+)(.*)$/i);
  if (!match) return trimmed;

  const [, scheme, authority, tail] = match;
  const lastAt = authority.lastIndexOf('@');
  if (lastAt === -1) return trimmed;

  const userInfo = authority.slice(0, lastAt);
  const hostPort = authority.slice(lastAt + 1);
  const firstColon = userInfo.indexOf(':');
  if (firstColon === -1) return trimmed;

  const username = userInfo.slice(0, firstColon);
  const password = userInfo.slice(firstColon + 1);
  if (!password.includes('@')) return trimmed;

  const safePassword = password.replace(/@/g, '%40');
  return `${scheme}${username}:${safePassword}@${hostPort}${tail}`;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  isTest,
  port: Number(process.env.PORT || 5000),
  mongodbUri: normalizeMongoUri(process.env.MONGODB_URI),
  mongodbDbName: (process.env.MONGODB_DB_NAME || 'trustvault').trim(),
  jwtSecret:
    rawJwtSecret ||
    (isTest ? 'test-only-jwt-secret-key-at-least-32-chars-long' : 'dev-only-jwt-secret-change-in-production-32chars'),
  jwtExpiresIn: cleanEnvStr(process.env.JWT_EXPIRES_IN, '1d'),
  cookieName: cleanEnvStr(process.env.COOKIE_NAME, 'trustvault_token'),
  cookieSecure,
  cookieSameSite,
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS || process.env.FRONTEND_URL),
  storageProvider: resolvedStorageProvider,
  cloudinary: {
    cloudName: cloudinaryCloudName,
    apiKey: cloudinaryApiKey,
    apiSecret: cloudinaryApiSecret,
    folder: cleanEnvStr(process.env.CLOUDINARY_FOLDER, 'trustvault_private')
  },
  localPrivateStorageDir:
    process.env.LOCAL_PRIVATE_STORAGE_DIR || path.resolve(__dirname, '../../.private_vault_storage'),
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 10),
  auditHashNamespace: process.env.AUDIT_HASH_NAMESPACE || 'TRUSTVAULT_AUDIT_V1',
  bcryptRounds: isTest ? 8 : 12
};
