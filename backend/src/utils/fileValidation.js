import path from 'path';

export const ALLOWED_FILE_TYPES = {
  pdf: {
    mimeTypes: ['application/pdf'],
    contentType: 'application/pdf'
  },
  doc: {
    mimeTypes: ['application/msword', 'application/octet-stream'],
    contentType: 'application/msword'
  },
  docx: {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip'
    ],
    contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  txt: {
    mimeTypes: ['text/plain'],
    contentType: 'text/plain; charset=utf-8'
  },
  png: {
    mimeTypes: ['image/png'],
    contentType: 'image/png'
  },
  jpg: {
    mimeTypes: ['image/jpeg', 'image/jpg'],
    contentType: 'image/jpeg'
  },
  jpeg: {
    mimeTypes: ['image/jpeg', 'image/jpg'],
    contentType: 'image/jpeg'
  }
};

/**
 * Sanitize an original filename to prevent path traversal, null byte injection,
 * and Content-Disposition header injection.
 */
export function sanitizeFilename(rawName) {
  if (!rawName || typeof rawName !== 'string') {
    return 'document';
  }
  // Strip directory components & control chars
  const base = path.basename(rawName).replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_').trim();
  if (!base || base === '.' || base === '..') {
    return 'document';
  }
  return base.slice(0, 200);
}

function hasMagicBytes(buffer, hexPrefix) {
  const bytes = Buffer.from(hexPrefix, 'hex');
  return buffer.length >= bytes.length && buffer.subarray(0, bytes.length).equals(bytes);
}

function isLikelyPlainText(buffer) {
  if (buffer.length === 0) return false;
  // Reject binary files containing NUL bytes
  for (let i = 0; i < Math.min(buffer.length, 8192); i++) {
    if (buffer[i] === 0x00) return false;
  }
  // Verify valid UTF-8 decoding without replacement characters when strict
  const decoded = new TextDecoder('utf-8', { fatal: true });
  try {
    decoded.decode(buffer);
    return true;
  } catch {
    return false;
  }
}

export function validateUploadedFile(file) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    return { valid: false, error: 'Uploaded file is empty or missing.' };
  }

  const sanitizedName = sanitizeFilename(file.originalname);
  const extRaw = path.extname(sanitizedName).toLowerCase().replace(/^\./, '');

  if (!extRaw || !ALLOWED_FILE_TYPES[extRaw]) {
    return {
      valid: false,
      error: 'Unsupported file extension. Allowed: PDF, DOC, DOCX, TXT, PNG, JPG.'
    };
  }

  const spec = ALLOWED_FILE_TYPES[extRaw];
  const declaredMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();

  if (!spec.mimeTypes.includes(declaredMime)) {
    return {
      valid: false,
      error: `MIME type "${declaredMime || 'unknown'}" does not match .${extRaw} extension.`
    };
  }

  // Verify file magic bytes / binary signature on server
  const buf = file.buffer;
  let signatureOk = false;

  switch (extRaw) {
    case 'pdf':
      signatureOk = buf.subarray(0, 5).toString('ascii') === '%PDF-';
      break;
    case 'png':
      signatureOk = hasMagicBytes(buf, '89504e470d0a1a0a');
      break;
    case 'jpg':
    case 'jpeg':
      signatureOk = hasMagicBytes(buf, 'ffd8ff');
      break;
    case 'doc':
      // OLE2 Compound Binary File signature
      signatureOk = hasMagicBytes(buf, 'd0cf11e0a1b11ae1');
      break;
    case 'docx':
      // OOXML ZIP container (PK\x03\x04) containing [Content_Types].xml or word/
      signatureOk =
        hasMagicBytes(buf, '504b0304') &&
        (buf.includes(Buffer.from('[Content_Types].xml')) || buf.includes(Buffer.from('word/')));
      break;
    case 'txt':
      signatureOk = isLikelyPlainText(buf);
      break;
    default:
      signatureOk = false;
  }

  if (!signatureOk) {
    return {
      valid: false,
      error: `File content signature does not match declared .${extRaw} format.`
    };
  }

  return {
    valid: true,
    sanitizedName,
    extension: extRaw,
    mimeType: spec.contentType.split(';')[0]
  };
}
