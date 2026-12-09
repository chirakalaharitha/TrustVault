import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import {
  getActiveStorageProvider,
  uploadPrivateObject,
  getPrivateObjectStream,
  deletePrivateObject
} from '../config/storage.js';

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function verifyStorage() {
  const provider = getActiveStorageProvider();
  console.log(`[verify:storage] Active STORAGE_PROVIDER: ${provider}`);

  if (provider === 'cloudinary') {
    const { cloudName, apiKey, apiSecret } = env.cloudinary;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new Error(
        'Cloudinary credentials missing in backend/.env. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      );
    }
  }

  const testUid = `verify-${uuidv4()}`;
  const samplePdf = Buffer.from(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
  );
  const expectedHash = crypto.createHash('sha256').update(samplePdf).digest('hex');

  console.log('[verify:storage] 1/4 Uploading test PDF to private storage...');
  const uploaded = await uploadPrivateObject({
    buffer: samplePdf,
    documentUid: testUid,
    extension: 'pdf',
    mimeType: 'application/pdf'
  });
  console.log(`[verify:storage] Uploaded OK (provider=${uploaded.storageProvider}, sha256=${uploaded.sha256.slice(0, 12)}...)`);

  if (uploaded.storageProvider === 'cloudinary') {
    const unsignedUrl = `https://res.cloudinary.com/${env.cloudinary.cloudName}/raw/upload/${uploaded.storageKey}`;
    const pubCheck = await fetch(unsignedUrl);
    console.log(`[verify:storage] 2/4 Public unsigned URL check -> HTTP ${pubCheck.status} (expected 401/404)`);
    if (pubCheck.ok) {
      await deletePrivateObject(uploaded).catch(() => {});
      throw new Error('SECURITY FAILURE: Uploaded asset was accessible via unsigned public URL!');
    }
  } else {
    console.log('[verify:storage] 2/4 Skipping public CDN check (local_private provider active).');
  }

  console.log('[verify:storage] 3/4 Streaming back via authenticated backend getter...');
  const stream = await getPrivateObjectStream({
    storageProvider: uploaded.storageProvider,
    storageKey: uploaded.storageKey,
    resourceType: uploaded.resourceType,
    extension: 'pdf'
  });
  const downloadedBuf = await streamToBuffer(stream);
  const downloadedHash = crypto.createHash('sha256').update(downloadedBuf).digest('hex');
  if (downloadedHash !== expectedHash) {
    await deletePrivateObject(uploaded).catch(() => {});
    throw new Error('Integrity mismatch between uploaded and downloaded bytes!');
  }
  console.log('[verify:storage] Authenticated stream SHA-256 matched.');

  console.log('[verify:storage] 4/4 Cleaning up test object from private storage...');
  await deletePrivateObject({
    storageProvider: uploaded.storageProvider,
    storageKey: uploaded.storageKey,
    resourceType: uploaded.resourceType
  });
  console.log('[verify:storage] Storage verification PASSED and test asset cleaned up.');
}

verifyStorage().catch((err) => {
  console.error('[verify:storage] FAILED:', err.message);
  process.exit(1);
});
