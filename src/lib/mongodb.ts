import mongoose from "mongoose";
import { env } from "@/lib/env";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

// Cached on globalThis so hot reloads and warm serverless invocations reuse one connection.
const globalForMongoose = globalThis as typeof globalThis & { _mongoose?: MongooseCache };
const cache: MongooseCache = (globalForMongoose._mongoose ??= { conn: null, promise: null });

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;

  cache.promise ??= mongoose.connect(env.mongodbUri, { bufferCommands: false });
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    // Reset so the next request retries instead of reusing a rejected promise.
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}
