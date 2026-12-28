import { MongoClient } from "mongodb";

type MongoGlobal = typeof globalThis & {
  __checkindeskMongoClientPromise?: Promise<MongoClient>;
};

const globalWithMongo = globalThis as MongoGlobal;

export async function getMongoDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required to connect to MongoDB.");

  if (!globalWithMongo.__checkindeskMongoClientPromise) {
    globalWithMongo.__checkindeskMongoClientPromise = new MongoClient(uri).connect();
  }

  const client = await globalWithMongo.__checkindeskMongoClientPromise;
  return client.db(process.env.MONGODB_DB || "checkindesk");
}
