import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_ENV_PATH = path.resolve(__dirname, '../../.env');
const EXAMPLE_ENV_PATH = path.resolve(__dirname, '../../../.env.example');
const BACKEND_ROOT = path.resolve(__dirname, '../..');

let nonTtyLines = null;
let nonTtyIndex = 0;

function nextNonTtyLine(questionText) {
  process.stdout.write(questionText);
  if (nonTtyLines === null) {
    const raw = fs.readFileSync(0, 'utf8');
    nonTtyLines = raw.split(/\r?\n/);
  }
  const line = nonTtyLines[nonTtyIndex] ?? '';
  nonTtyIndex += 1;
  process.stdout.write('\n');
  return Promise.resolve(line.trim());
}

function promptVisible(questionText) {
  if (!process.stdin.isTTY) {
    return nextNonTtyLine(questionText);
  }
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    rl.question(questionText, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptMasked(questionText) {
  if (!process.stdin.isTTY) {
    return nextNonTtyLine(questionText);
  }

  return new Promise((resolve) => {
    process.stdout.write(questionText);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    let value = '';
    let finished = false;

    const cleanup = () => {
      stdin.removeListener('data', onData);
      if (stdin.isTTY) {
        stdin.setRawMode(Boolean(wasRaw));
      }
      stdin.pause();
    };

    const onData = (buf) => {
      if (finished) return;
      // Strip bracketed-paste wrappers & ANSI escape sequences so pasted secrets stay exact
      const str = buf
        .toString('utf8')
        .replace(/\x1b\[20[01]~/g, '')
        .replace(/\x1b\[[0-9;]*[A-Za-z~]/g, '');

      for (const ch of str) {
        if (ch === '\u0003') {
          finished = true;
          cleanup();
          process.stdout.write('\nSetup cancelled.\n');
          process.exit(130);
        }
        if (ch === '\r' || ch === '\n') {
          finished = true;
          cleanup();
          process.stdout.write('\n');
          resolve(value.trim());
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        // Ignore control / ANSI escape characters while accepting printable UTF-8
        if (ch.charCodeAt(0) >= 32) {
          value += ch;
          process.stdout.write('*');
        }
      }
    };

    stdin.on('data', onData);
  });
}

async function promptNonEmpty({ label, masked = false, validate }) {
  while (true) {
    const val = masked ? await promptMasked(`${label}: `) : await promptVisible(`${label}: `);
    if (!val) {
      console.log('  Value cannot be empty. Please try again.');
      continue;
    }
    if (validate) {
      const err = validate(val);
      if (err) {
        console.log(`  Invalid input: ${err}`);
        continue;
      }
    }
    return val;
  }
}

export function updateEnvContent(existingContent, updates) {
  const lines = existingContent ? existingContent.split(/\r?\n/) : [];
  const seen = new Set();

  const updatedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !line.includes('=')) {
      return line;
    }
    const eqIndex = line.indexOf('=');
    const key = line.slice(0, eqIndex).trim();
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      seen.add(key);
      return `${key}=${updates[key]}`;
    }
    return line;
  });

  for (const [key, val] of Object.entries(updates)) {
    if (!seen.has(key)) {
      updatedLines.push(`${key}=${val}`);
    }
  }

  return `${updatedLines.join('\n').replace(/\n+$/, '')}\n`;
}

function parseEnvToMap(content) {
  const map = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !line.includes('=')) continue;
    const eqIndex = line.indexOf('=');
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim();
    map[key] = val;
  }
  return map;
}

function verifyNoPlaceholders(envMap) {
  const uri = envMap.MONGODB_URI || '';
  const checks = {
    MONGODB_URI_VALID:
      (uri.startsWith('mongodb+srv://') || uri.startsWith('mongodb://')) &&
      !uri.includes('<username>') &&
      !uri.includes('<db_password>') &&
      !uri.includes('<password>') &&
      !uri.includes('xxxxxx'),
    MONGODB_DB_NAME_TRUSTVAULT: envMap.MONGODB_DB_NAME === 'trustvault',
    JWT_SECRET_PRESERVED: (envMap.JWT_SECRET || '').length >= 32,
    STORAGE_PROVIDER_CLOUDINARY: envMap.STORAGE_PROVIDER === 'cloudinary',
    CLOUDINARY_CLOUD_NAME_SET: Boolean(envMap.CLOUDINARY_CLOUD_NAME && !envMap.CLOUDINARY_CLOUD_NAME.includes('your_')),
    CLOUDINARY_API_KEY_SET: Boolean(envMap.CLOUDINARY_API_KEY && !envMap.CLOUDINARY_API_KEY.includes('your_')),
    CLOUDINARY_API_SECRET_SET: Boolean(envMap.CLOUDINARY_API_SECRET && !envMap.CLOUDINARY_API_SECRET.includes('your_'))
  };

  return checks;
}

async function runWizard() {
  const envPath = process.env.TRUSTVAULT_ENV_PATH || DEFAULT_ENV_PATH;
  const skipLiveVerify = process.argv.includes('--skip-verify');
  const cloudinaryOnly = process.argv.includes('--cloudinary-only');

  console.log('==================================================');
  console.log(' TrustVault Secure Local Setup Wizard');
  console.log('==================================================');
  console.log('Target file: backend/.env (excluded from Git)');
  console.log('Sensitive inputs are masked (*) and never printed.\n');

  let baseContent = '';
  if (fs.existsSync(envPath)) {
    baseContent = fs.readFileSync(envPath, 'utf8');
  } else if (fs.existsSync(EXAMPLE_ENV_PATH)) {
    baseContent = fs.readFileSync(EXAMPLE_ENV_PATH, 'utf8');
  }

  const updates = { STORAGE_PROVIDER: 'cloudinary' };

  if (!cloudinaryOnly) {
    console.log('--- Step 1: MongoDB Atlas ---');
    updates.MONGODB_URI = await promptNonEmpty({
      label: 'Paste MongoDB Atlas SRV connection string (input hidden)',
      masked: true,
      validate: (val) => {
        if (!val.startsWith('mongodb+srv://') && !val.startsWith('mongodb://')) {
          return 'Connection string must start with mongodb+srv:// or mongodb://';
        }
        if (val.includes('<username>') || val.includes('<db_password>') || val.includes('<password>') || val.includes('xxxxxx')) {
          return 'Replace all placeholder tokens (<username>, <db_password>, xxxxxx) before submitting.';
        }
        return null;
      }
    });
  }

  console.log('\n--- Step 2: Cloudinary Private Storage ---');
  updates.CLOUDINARY_CLOUD_NAME = await promptNonEmpty({
    label: 'Cloudinary Cloud Name',
    masked: false,
    validate: (val) => (val.includes('your_') ? 'Replace placeholder value.' : null)
  });

  updates.CLOUDINARY_API_KEY = await promptNonEmpty({
    label: 'Cloudinary API Key',
    masked: false,
    validate: (val) => (val.includes('your_') ? 'Replace placeholder value.' : null)
  });

  updates.CLOUDINARY_API_SECRET = await promptNonEmpty({
    label: 'Cloudinary API Secret (input hidden)',
    masked: true,
    validate: (val) => (val.includes('your_') ? 'Replace placeholder value.' : null)
  });

  const nextContent = updateEnvContent(baseContent, updates);

  fs.writeFileSync(envPath, nextContent, { encoding: 'utf8', mode: 0o600 });
  console.log('\n[setup] Updated 5 variables in backend/.env (JWT_SECRET and other settings preserved).');

  const parsed = parseEnvToMap(nextContent);
  const checks = verifyNoPlaceholders(parsed);
  console.log('\n--- Step 3: Configuration Verification (No Secrets Shown) ---');
  for (const [key, passed] of Object.entries(checks)) {
    console.log(`  ${passed ? 'PASS' : 'FAIL'} - ${key}`);
  }

  if (Object.values(checks).some((ok) => !ok)) {
    console.error('\n[setup] Configuration check failed. Please re-run the wizard.');
    process.exit(1);
  }

  if (skipLiveVerify) {
    console.log('\n[setup] --skip-verify passed; skipping live Atlas and Cloudinary checks.');
    return;
  }

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  console.log('\n--- Step 4: Verifying MongoDB Atlas Connectivity & Indexes ---');
  try {
    execFileSync(npmCmd, ['run', 'db:init'], {
      cwd: BACKEND_ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32'
    });
    console.log('[setup] MongoDB Atlas verification PASSED.');
  } catch {
    console.error('[setup] MongoDB Atlas verification FAILED. Check your URI, password, or Atlas Network Access (0.0.0.0/0).');
    process.exit(1);
  }

  console.log('\n--- Step 5: Verifying Cloudinary Authenticated Storage ---');
  try {
    execFileSync(npmCmd, ['run', 'verify:storage'], {
      cwd: BACKEND_ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32'
    });
    console.log('[setup] Cloudinary authenticated storage verification PASSED.');
  } catch {
    console.error('[setup] Cloudinary verification FAILED. Check Cloud Name, API Key, and API Secret.');
    process.exit(1);
  }

  console.log('\n==================================================');
  console.log(' ALL LOCAL CLOUD CHECKS PASSED!');
  console.log('==================================================');
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  runWizard().catch((err) => {
    const safeMsg = (err?.message || String(err)).replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://<redacted>@');
    console.error('[setup] Unexpected error:', safeMsg);
    process.exit(1);
  });
}
