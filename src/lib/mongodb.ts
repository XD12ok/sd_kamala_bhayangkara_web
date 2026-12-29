import { MongoClient } from "mongodb";

export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) return null;
  const dbName = process.env.MONGODB_DB || "sd_bhayangkara";
  const g = globalThis as unknown as { _mongo?: Promise<MongoClient> };
  if (!g._mongo) g._mongo = new MongoClient(uri).connect();
  try {
    const client = await g._mongo;
    return client.db(dbName);
  } catch {
    g._mongo = undefined; // retry next request; avoids caching a rejected connect promise
    return null;
  }
}
