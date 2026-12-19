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
  let json = String(body?.json ?? '');
  let updatedAt = Number(body?.updatedAt) || Date.now();
  if (json.length > MAX) throw new HttpError(413, 'This item is too large to sync.');
  if (key === 'rewards') ({ json, updatedAt } = await guardSparks(userId, json, updatedAt));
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

/* Sparks are spent on the server (visits, Talk), so the app can't simply upload a bigger number.
   Earning in the app tops out near 81 a day (60 + streak bonus); gift codes, visit refunds and
   Talk refunds are added on the server and don't pass through here. An upload may raise Sparks by
   at most SYNC_DAILY a day (more after days offline); anything above is trimmed, and the trimmed
   copy is stamped newer so the app pulls the corrected number back. */
const SYNC_DAILY = 100, FIRST_MAX = 1000, OFFLINE_MAX = 700;
async function guardSparks(userId: string, json: string, updatedAt: number) {
  let next: any;
  try { next = JSON.parse(json); } catch { return { json, updatedAt }; }
  const kv = (await db()).collection('kv');
  const doc = await kv.findOne({ userId, key: 'rewards' });
  if (doc && updatedAt <= (Number(doc.updatedAt) || 0)) return { json, updatedAt }; // older copy: ignored anyway
  let prev = 0;
  try { prev = Number(JSON.parse(doc?.json || '{}').sparks) || 0; } catch {}
  const want = Math.max(0, Math.floor(Number(next?.sparks) || 0));
  const delta = want - prev;
  if (delta <= 0) return { json, updatedAt };
  let allow: number;
  if (!doc) allow = FIRST_MAX;
  else {
    const days = (Date.now() - (Number(doc.updatedAt) || 0)) / 86400_000;
    if (days >= 1) allow = Math.min(OFFLINE_MAX, SYNC_DAILY * Math.ceil(days));
    else {
      const day = new Date().toISOString().slice(0, 10);
      const usage = (await db()).collection('usage');
      const u = await usage.findOneAndUpdate({ userId, day }, { $inc: { sparksSync: delta }, $setOnInsert: { createdAt: new Date() } }, { upsert: true, returnDocument: 'after' });
      const over = Math.max(0, (u?.sparksSync ?? delta) - SYNC_DAILY);
      if (over) await usage.updateOne({ userId, day }, { $inc: { sparksSync: -Math.min(over, delta) } });
      allow = Math.max(0, delta - over);
    }
  }
  if (delta <= allow) return { json, updatedAt };
  next.sparks = prev + allow;
  console.warn('[sparks] trimmed upload', { delta, allow });
  return { json: JSON.stringify(next), updatedAt: Math.max(updatedAt, Number(doc?.updatedAt) || 0) + 1 };
}
