import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import { env } from './env.js';
import { AppError } from '../utils/errors.js';

let cloudinaryConfigured = false;

function ensureCloudinaryConfigured() {
  if (cloudinaryConfigured) return;
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary credentials missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true
  });
  cloudinaryConfigured = true;
}

function resolveSafeLocalPath(storageKey) {
  // Strictly enforce safe alphanumeric/hyphen/underscore/dot key with no path traversal
  if (!/^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9]+)?$/.test(storageKey)) {
    throw new Error('Invalid storage key format.');
  }
  const baseDir = path.resolve(env.localPrivateStorageDir);
  const resolved = path.resolve(baseDir, storageKey);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Path traversal attempt detected in storage key.');
  }
  return { baseDir, resolved };
}

function getCloudinaryResourceType(mimeType) {
  if (mimeType === 'image/png' || mimeType === 'image/jpeg') {
    return 'image';
  }
  return 'raw';
}

export function getActiveStorageProvider() {
  if (env.storageProvider === 'local_private') {
    return 'local_private';
  }
  return 'cloudinary';
}

/**
 * Upload an object buffer to private persistent storage.
 * Never returns a public URL; returns an opaque internal storageKey + metadata.
 */
export async function uploadPrivateObject({ buffer, documentUid, extension, mimeType }) {
  const provider = getActiveStorageProvider();
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  if (provider === 'local_private') {
    const storageKey = `${documentUid}.${extension}`;
    const { baseDir, resolved } = resolveSafeLocalPath(storageKey);
    await fs.mkdir(baseDir, { recursive: true, mode: 0o700 });
    await fs.writeFile(resolved, buffer, { mode: 0o600 });
    return {
      storageProvider: 'local_private',
      storageKey,
      resourceType: getCloudinaryResourceType(mimeType),
      sha256
    };
  }

  ensureCloudinaryConfigured();
  const resourceType = getCloudinaryResourceType(mimeType);
  // For 'raw' resources, include the extension in public_id so Cloudinary preserves exact filename extension
  const publicId =
    resourceType === 'raw'
      ? `${env.cloudinary.folder}/${documentUid}.${extension}`
      : `${env.cloudinary.folder}/${documentUid}`;

  const result = await new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: resourceType,
        type: 'authenticated',
        overwrite: false,
        invalidate: true
      },
      (error, uploadResult) => {
        if (error) {
          console.error('[TrustVault Storage] Cloudinary upload failed:', error.message || error);
          return reject(
            new AppError(
              'Private cloud storage upload failed. Check Cloudinary configuration.',
              502,
              'STORAGE_UPLOAD_ERROR'
            )
          );
        }
        return resolve(uploadResult);
      }
    );

    Readable.from(buffer).pipe(uploadStream);
  });

  return {
    storageProvider: 'cloudinary',
    storageKey: result.public_id,
    resourceType: result.resource_type || resourceType,
    sha256
  };
}

/**
 * Retrieve a readable Node.js stream for an object from private storage.
 * Signed URLs (for Cloudinary authenticated assets) have a 30-second TTL,
 * are consumed solely by the backend server, and are NEVER exposed to clients.
 */
export async function getPrivateObjectStream({ storageProvider, storageKey, resourceType, extension }) {
  if (storageProvider === 'local_private') {
    const { resolved } = resolveSafeLocalPath(storageKey);
    await fs.access(resolved);
    return createReadStream(resolved);
  }

  ensureCloudinaryConfigured();
  const expiresAt = Math.floor(Date.now() / 1000) + 30;
  // For 'raw' resources whose public_id already ends with .ext, omit format to avoid double extension
  const effectiveResourceType = resourceType || 'raw';
  const format =
    effectiveResourceType === 'raw' && extension && storageKey.endsWith(`.${extension}`)
      ? ''
      : extension || '';

  const signedDownloadUrl = cloudinary.utils.private_download_url(
    storageKey,
    format,
    {
      resource_type: effectiveResourceType,
      type: 'authenticated',
      expires_at: expiresAt
    }
  );

  const response = await fetch(signedDownloadUrl, {
    method: 'GET',
    cache: 'no-store'
  });

  if (!response.ok || !response.body) {
    throw new Error(`Failed to fetch private object from Cloudinary (status ${response.status}).`);
  }

  return Readable.fromWeb(response.body);
}

/**
 * Permanently delete an object from private storage.
 */
export async function deletePrivateObject({ storageProvider, storageKey, resourceType }) {
  if (storageProvider === 'local_private') {
    const { resolved } = resolveSafeLocalPath(storageKey);
    await fs.unlink(resolved).catch((err) => {
      if (err.code !== 'ENOENT') throw err;
    });
    return;
  }

  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(storageKey, {
    resource_type: resourceType || 'raw',
    type: 'authenticated',
    invalidate: true
  });
}
