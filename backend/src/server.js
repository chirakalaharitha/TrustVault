import { env } from './config/env.js';
import { connectDB, isTransactionSupported } from './config/db.js';
import { createApp } from './app.js';

function sanitizeErrorMessage(err) {
  const msg = err?.message || String(err);
  return msg.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://<redacted>@');
}

async function connectWithRetry() {
  const retryDelayMs = 5000;
  while (true) {
    try {
      const conn = await connectDB();
      console.log(
        `[TrustVault] Connected to MongoDB Atlas (database: "${conn.name}", transactions: ${isTransactionSupported()}).`
      );
      return;
    } catch (err) {
      console.error(
        `[TrustVault] MongoDB connection error (retrying in ${retryDelayMs / 1000}s):`,
        sanitizeErrorMessage(err)
      );
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
}

function startServer() {
  const app = createApp();

  // Bind immediately to 0.0.0.0:$PORT so Render health checks succeed without waiting on DB cold start
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[TrustVault] Server listening on 0.0.0.0:${env.port} (${env.nodeEnv})`);
  });

  server.on('error', (err) => {
    console.error('[TrustVault] HTTP server error:', sanitizeErrorMessage(err));
    process.exit(1);
  });

  // Initiate real MongoDB Atlas connection immediately after HTTP port is bound
  connectWithRetry();
}

startServer();
