import mongoose from 'mongoose';
import { env } from './env.js';

let supportsTransactions = false;

export async function connectDB(uriOverride) {
  const uri = uriOverride || env.mongodbUri;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured. Set MONGODB_URI in your environment.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    dbName: uriOverride ? undefined : env.mongodbDbName,
    serverSelectionTimeoutMS: 10000
  });

  // Detect whether MongoDB deployment supports multi-document ACID transactions (Replica Set / Mongos)
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    supportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    supportsTransactions = false;
  }

  return mongoose.connection;
}

export function isTransactionSupported() {
  return supportsTransactions;
}

export async function runInTransaction(workFn) {
  if (!supportsTransactions) {
    return workFn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
