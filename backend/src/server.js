import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

async function startServer() {
  try {
    await connectDB();
    console.log('[TrustVault] Connected to MongoDB.');

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`[TrustVault] Server listening on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('[TrustVault] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
