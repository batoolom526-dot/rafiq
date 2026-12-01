import { db, HttpError } from './db.js';

/* Same document model the web app already uses for claude.ai sync:
   one doc per area ({key, json, updatedAt}); last write wins per area. */
const KEY = /^[A-Za-z0-9_]{1,64}$/;
const MAX = 2 * 1024 * 1024;

export async function list(userId: string) {
  const docs = await (await db()).collection('kv').find({ userId }, { projection: { _id: 0, key: 1, json: 1, updatedAt: 1 } }).toArray();
  return { docs };
}

export async function put(userId: string, key: string, body: any) {
  if (!KEY.test(key)) throw new HttpError(400, 'Invalid key.');
  const json = String(body?.json ?? '');
  const updatedAt = Number(body?.updatedAt) || Date.now();
  if (json.length > MAX) throw new HttpError(413, 'This item is too large to sync.');
  await (await db()).collection('kv').updateOne(
    { userId, key },
    [{ $set: { json: { $cond: [{ $gt: [updatedAt, { $ifNull: ['$updatedAt', 0] }] }, json, '$json'] }, updatedAt: { $max: [updatedAt, { $ifNull: ['$updatedAt', 0] }] } } }],
    { upsert: true },
  );
  return { ok: true };
}

export async function remove(userId: string, key?: string) {
  const kv = (await db()).collection('kv');
  if (key) {
    if (!KEY.test(key)) throw new HttpError(400, 'Invalid key.');
    await kv.deleteOne({ userId, key });
  } else await kv.deleteMany({ userId });
  return { ok: true };
}
