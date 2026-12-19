import { MongoClient, type Db } from 'mongodb';

/* One cached client per serverless instance (reused across warm invocations). */
let clientPromise: Promise<MongoClient> | null = null;
let indexed = false;

export async function db(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new HttpError(503, 'Database is not configured (MONGODB_URI missing).');
  if (!clientPromise) clientPromise = new MongoClient(uri, { maxPoolSize: 5 }).connect();
  const d = (await clientPromise).db(process.env.MONGODB_DB || 'rafiq');
  if (!indexed) {
    indexed = true;
    await Promise.all([
      d.collection('users').createIndex({ email: 1 }, { unique: true }),
      d.collection('kv').createIndex({ userId: 1, key: 1 }, { unique: true }),
      d.collection('usage').createIndex({ userId: 1, day: 1 }, { unique: true }),
      d.collection('usage').createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 40 }),
    ]).catch(() => {
      indexed = false;
    });
  }
  return d;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Per-user daily quotas so one account can't run up the AI or voice bill. */
export async function consume(userId: string, field: 'ai' | 'ttsChars' | 'stt' | 'friendAdd' | 'report' | 'talkStart' | 'talkMsg' | 'sparksSync', amount: number, limit: number) {
  const day = new Date().toISOString().slice(0, 10);
  const usage = (await db()).collection('usage');
  const doc = await usage.findOneAndUpdate(
    { userId, day },
    { $inc: { [field]: amount }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  );
  if ((doc?.[field] ?? 0) > limit) throw new HttpError(429, 'Daily limit reached. It resets tomorrow.');
}
