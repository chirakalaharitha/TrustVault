import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';
import { AuditLog } from '../models/AuditLog.js';
import { AuditChainHead } from '../models/AuditChainHead.js';
import { RevokedToken } from '../models/RevokedToken.js';
import { GENESIS_PREVIOUS_HASH } from '../utils/canonicalHash.js';

async function initDatabase() {
  await connectDB();
  console.log(`[db:init] Connected to MongoDB database "${mongoose.connection.name}". Syncing indexes...`);

  await Promise.all([
    User.syncIndexes(),
    Document.syncIndexes(),
    Share.syncIndexes(),
    AuditLog.syncIndexes(),
    RevokedToken.syncIndexes()
  ]);

  await AuditChainHead.updateOne(
    { _id: 'GLOBAL_AUDIT_CHAIN' },
    { $setOnInsert: { sequence: 0, lastHash: GENESIS_PREVIOUS_HASH } },
    { upsert: true }
  );

  // Optionally bootstrap initial Admin if ADMIN_BOOTSTRAP_EMAIL & ADMIN_BOOTSTRAP_PASSWORD are provided
  const adminEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;

  if (adminEmail && adminPassword) {
    const existingAdmin = await User.findOne({ email: adminEmail });
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(adminPassword, env.bcryptRounds);
      await User.create({
        name: process.env.ADMIN_BOOTSTRAP_NAME || 'TrustVault Security Admin',
        email: adminEmail,
        passwordHash,
        role: 'Admin'
      });
      console.log(`[db:init] Bootstrapped Admin account: ${adminEmail}`);
    } else {
      console.log(`[db:init] Admin account already exists: ${adminEmail}`);
    }
  }

  console.log('[db:init] Database initialization complete.');
  await disconnectDB();
}

initDatabase().catch((err) => {
  const safeMsg = (err?.message || String(err)).replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://<redacted>@');
  console.error('[db:init] Initialization failed:', safeMsg);
  process.exit(1);
});
