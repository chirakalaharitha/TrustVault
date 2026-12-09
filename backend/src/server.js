import { env } from './config/env.js';
import { connectDB, isTransactionSupported } from './config/db.js';
import { createApp } from './app.js';

function sanitizeErrorMessage(err) {
  const msg = err?.message || String(err);
  return msg.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://<redacted>@');
}

async function startServer() {
  try {
    const conn = await connectDB();
    console.log(
      `[TrustVault] Connected to MongoDB Atlas (database: "${conn.name}", transactions: ${isTransactionSupported()}).`
    );

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`[TrustVault] Server listening on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('[TrustVault] Failed to start server:', sanitizeErrorMessage(err));
    process.exit(1);
  }
}

startServer();
