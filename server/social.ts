import { ObjectId } from 'mongodb';
import { randomInt } from 'crypto';
import { db, HttpError, consume } from './db.js';

/* Friends and desktop visits.
   - Friends only: you add someone by their friend code, they accept.
   - A visit costs the visitor 12 Sparks; the friend visited gets a 3 Sparks gift.
   - Never while the friend is focusing, asleep, offline or has visits turned off.
   - Daily caps: 3 visits sent, 2 to the same friend, 6 received. */
export const VISIT_COST = 12;
export const VISIT_GIFT = 3;
const SENT_PER_DAY = 3, SAME_FRIEND_PER_DAY = 2, RECEIVED_PER_DAY = 6;
const ONLINE_MS = 3 * 60_000; // presence heartbeat every minute; 3 missed = offline
const VISIT_MS = 2 * 60_000; // how long a visitor stays
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L

const today = () => new Date().toISOString().slice(0, 10);
const oid = (id: string) => {
  try { return new ObjectId(id); } catch { throw new HttpError(400, 'Invalid id.'); }
};
const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

let indexed = false;
async function cols() {
  const d = await db();
  if (!indexed) {
    indexed = true;
    await Promise.all([
      d.collection('users').createIndex({ friendCode: 1 }, { unique: true, sparse: true }),
      d.collection('friends').createIndex({ a: 1, b: 1 }, { unique: true }),
      d.collection('friends').createIndex({ b: 1 }),
      d.collection('presence').createIndex({ userId: 1 }, { unique: true }),
      d.collection('visits').createIndex({ to: 1, status: 1 }),
      d.collection('visits').createIndex({ from: 1, day: 1 }),
      d.collection('visits').createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }),
    ]).catch(() => { indexed = false; });
  }
  return { users: d.collection('users'), friends: d.collection('friends'), presence: d.collection('presence'), visits: d.collection('visits'), kv: d.collection('kv') };
}

async function friendCode(userId: string): Promise<string> {
  const { users } = await cols();
  const u = await users.findOne({ _id: oid(userId) }, { projection: { friendCode: 1 } });
  if (u?.friendCode) return u.friendCode;
  for (let i = 0; i < 5; i++) {
    const code = Array.from({ length: 7 }, () => CODE_ABC[randomInt(CODE_ABC.length)]).join('');
    try {
      await users.updateOne({ _id: oid(userId), friendCode: { $exists: false } }, { $set: { friendCode: code } });
      const again = await users.findOne({ _id: oid(userId) }, { projection: { friendCode: 1 } });
      if (again?.friendCode) return again.friendCode;
    } catch (e: any) {
      if (e?.code !== 11000) throw e; // collision: try another code
    }
  }
  throw new HttpError(500, 'Could not create a friend code. Try again.');
}

/** Sparks live in the user's synced `rewards` document; change them with optimistic concurrency. */
async function addSparks(userId: string, amount: number, reason: string) {
  const { kv } = await cols();
  for (let i = 0; i < 4; i++) {
    const doc = await kv.findOne({ userId, key: 'rewards' });
    let r: any = {};
    try { r = doc ? JSON.parse(doc.json) : {}; } catch { r = {}; }
    const sparks = Number(r.sparks) || 0;
    if (amount < 0 && sparks + amount < 0) throw new HttpError(402, `You need ${-amount} Sparks for a visit. You have ${sparks}.`);
    r.sparks = sparks + amount;
    r.ledger = Array.isArray(r.ledger) ? r.ledger : [];
    r.ledger.push({ id: new ObjectId().toHexString(), ts: Date.now(), amount, reason });
    const prev = Number(doc?.updatedAt) || 0;
    const updatedAt = Math.max(Date.now(), prev + 1);
    const res = doc
      ? await kv.updateOne({ userId, key: 'rewards', updatedAt: doc.updatedAt }, { $set: { json: JSON.stringify(r), updatedAt } })
      : await kv.updateOne({ userId, key: 'rewards' }, { $setOnInsert: { json: JSON.stringify(r), updatedAt } }, { upsert: true });
    if (res.modifiedCount || res.upsertedCount) return r.sparks as number;
  }
  throw new HttpError(409, 'Sparks were busy updating. Try again.');
}

async function isFriend(a: string, b: string) {
  const { friends } = await cols();
  const [x, y] = pair(a, b);
  return !!(await friends.findOne({ a: x, b: y, status: 'accepted' }));
}

/** GET friends: your code, friends with live status, requests, today's visits left. */
export async function list(userId: string) {
  const { users, friends, presence, visits } = await cols();
  const rows = await friends.find({ $or: [{ a: userId }, { b: userId }] }).toArray();
  const otherOf = (r: any) => (r.a === userId ? r.b : r.a);
  const ids = rows.map(otherOf);
  const people = await users.find({ _id: { $in: ids.map(oid) } }, { projection: { name: 1 } }).toArray();
  const pres = await presence.find({ userId: { $in: ids } }).toArray();
  const nameOf = (id: string) => people.find((p) => String(p._id) === id)?.name || 'Friend';
  const statusOf = (id: string) => {
    const p = pres.find((x) => x.userId === id);
    if (!p || Date.now() - p.at > ONLINE_MS) return 'offline';
    if (p.away) return 'away';
    if (!p.allowVisits) return 'closed';
    return p.busy || 'online'; // 'focus' | 'sleep' | 'online'
  };
  const sentToday = await visits.find({ from: userId, day: today() }).toArray();
  return {
    code: await friendCode(userId),
    cost: VISIT_COST,
    gift: VISIT_GIFT,
    visitsLeft: Math.max(0, SENT_PER_DAY - sentToday.length),
    friends: rows.filter((r) => r.status === 'accepted').map((r) => {
      const id = otherOf(r);
      const p = pres.find((x) => x.userId === id);
      return { id, name: nameOf(id), companion: p?.companion || 'Rafiq', status: statusOf(id), visitedToday: sentToday.filter((v) => v.to === id).length };
    }),
    incoming: rows.filter((r) => r.status === 'pending' && r.requestedBy !== userId).map((r) => ({ id: otherOf(r), name: nameOf(otherOf(r)) })),
    outgoing: rows.filter((r) => r.status === 'pending' && r.requestedBy === userId).map((r) => ({ id: otherOf(r), name: nameOf(otherOf(r)) })),
  };
}

export async function add(userId: string, body: any) {
  await consume(userId, 'friendAdd', 1, 20); // slows down code guessing
  const code = String(body?.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 7) throw new HttpError(400, 'Friend codes have 7 letters and numbers.');
  const { users, friends } = await cols();
  const other = await users.findOne({ friendCode: code }, { projection: { name: 1 } });
  if (!other) throw new HttpError(404, 'No one has that friend code. Check it and try again.');
  const otherId = String(other._id);
  if (otherId === userId) throw new HttpError(400, 'That’s your own code!');
  const [a, b] = pair(userId, otherId);
  const existing = await friends.findOne({ a, b });
  if (existing?.status === 'accepted') return { ok: true, status: 'accepted', name: other.name || 'Friend' };
  if (existing && existing.requestedBy !== userId) { // they already asked you: accept
    await friends.updateOne({ a, b }, { $set: { status: 'accepted', acceptedAt: new Date() } });
    return { ok: true, status: 'accepted', name: other.name || 'Friend' };
  }
  await friends.updateOne({ a, b }, { $setOnInsert: { a, b, requestedBy: userId, status: 'pending', createdAt: new Date() } }, { upsert: true });
  return { ok: true, status: 'pending', name: other.name || 'Friend' };
}

export async function respond(userId: string, body: any, accept: boolean) {
  const otherId = String(body?.id || '');
  oid(otherId);
  const { friends } = await cols();
  const [a, b] = pair(userId, otherId);
  const row = await friends.findOne({ a, b, status: 'pending' });
  if (!row || row.requestedBy === userId) throw new HttpError(404, 'No request from this person.');
  if (accept) await friends.updateOne({ a, b }, { $set: { status: 'accepted', acceptedAt: new Date() } });
  else await friends.deleteOne({ a, b });
  return { ok: true };
}

export async function remove(userId: string, otherId: string) {
  oid(otherId);
  const { friends } = await cols();
  const [a, b] = pair(userId, otherId);
  await friends.deleteOne({ a, b });
  return { ok: true };
}

/** Desktop heartbeat (every minute): says if you can be visited and collects visits waiting for you. */
export async function heartbeat(userId: string, body: any) {
  const { presence, visits } = await cols();
  const busy = ['focus', 'sleep'].includes(body?.busy) ? body.busy : null;
  await presence.updateOne(
    { userId },
    { $set: { userId, at: Date.now(), busy, away: !!body?.away, allowVisits: body?.allowVisits !== false, companion: String(body?.companion || 'Rafiq').slice(0, 20), look: sanitizeLook(body?.look), outfit: String(body?.outfit || 'usual').slice(0, 20) } },
    { upsert: true },
  );
  const waiting = await visits.find({ to: userId, status: 'sent' }).sort({ createdAt: 1 }).limit(1).toArray();
  if (waiting.length) await visits.updateMany({ _id: { $in: waiting.map((v) => v._id) } }, { $set: { status: 'arrived', arrivedAt: new Date() } });
  const back = await visits.find({ from: userId, status: { $in: ['arrived', 'sent'] }, createdAt: { $lt: new Date(Date.now() - VISIT_MS) } }).toArray();
  if (back.length) await visits.updateMany({ _id: { $in: back.map((v) => v._id) } }, { $set: { status: 'done' } });
  return {
    visitors: waiting.map((v) => ({ id: String(v._id), name: v.fromName, companion: v.companion, look: v.look, outfit: v.outfit, message: v.message, gift: v.gift, stayMs: VISIT_MS })),
    returned: back.map((v) => ({ id: String(v._id), to: v.toName, status: v.status })),
  };
}

const sanitizeLook = (l: any) => {
  if (!l || typeof l !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const k of ['gender', 'skin', 'hijab', 'hijabColor', 'hair', 'hairStyle', 'eyes', 'glasses', 'beard']) {
    const v = l[k];
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && /^[#A-Za-z0-9]{1,20}$/.test(v)) out[k] = v;
  }
  return out;
};

/** POST visits {to, message}: pay 12 Sparks, gift 3, and send your companion over. */
export async function visit(userId: string, body: any) {
  const to = String(body?.to || '');
  oid(to);
  if (!(await isFriend(userId, to))) throw new HttpError(403, 'You can only visit friends.');
  const { users, presence, visits } = await cols();
  const p = await presence.findOne({ userId: to });
  if (!p || Date.now() - p.at > ONLINE_MS) throw new HttpError(409, 'Your friend’s Rafiq is offline right now.');
  if (!p.allowVisits) throw new HttpError(409, 'Your friend has visits turned off.');
  if (p.busy === 'focus') throw new HttpError(409, 'Your friend is focusing. Try again after their session.');
  if (p.busy === 'sleep') throw new HttpError(409, 'Shh, your friend is asleep. Try tomorrow.');
  if (p.away) throw new HttpError(409, 'Your friend’s Rafiq is out visiting someone. Try again in a few minutes.');
  const day = today();
  const [sent, same, received, pending] = await Promise.all([
    visits.countDocuments({ from: userId, day }),
    visits.countDocuments({ from: userId, to, day }),
    visits.countDocuments({ to, day }),
    visits.countDocuments({ $or: [{ from: userId }, { to }], status: { $in: ['sent', 'arrived'] }, createdAt: { $gt: new Date(Date.now() - VISIT_MS) } }),
  ]);
  if (sent >= SENT_PER_DAY) throw new HttpError(429, `That’s ${SENT_PER_DAY} visits today. Your Rafiq needs to rest!`);
  if (same >= SAME_FRIEND_PER_DAY) throw new HttpError(429, 'You already visited this friend twice today.');
  if (received >= RECEIVED_PER_DAY) throw new HttpError(429, 'Your friend had lots of visitors today. Try tomorrow.');
  if (pending) throw new HttpError(409, 'A visit is already happening. Wait a couple of minutes.');
  const [me, friend, mine] = await Promise.all([
    users.findOne({ _id: oid(userId) }, { projection: { name: 1 } }),
    users.findOne({ _id: oid(to) }, { projection: { name: 1 } }),
    presence.findOne({ userId }),
  ]);
  const sparks = await addSparks(userId, -VISIT_COST, 'visit.sent');
  try {
    await addSparks(to, VISIT_GIFT, 'visit.gift');
  } catch (e) {
    await addSparks(userId, VISIT_COST, 'visit.refund').catch(() => {}); // give it back if the gift failed
    throw e;
  }
  await visits.insertOne({
    from: userId, to, day, status: 'sent', createdAt: new Date(), gift: VISIT_GIFT,
    fromName: me?.name || 'Your friend', toName: friend?.name || 'your friend',
    companion: mine?.companion || 'Rafiq', look: mine?.look || null, outfit: mine?.outfit || 'usual',
    message: String(body?.message || '').replace(/\s+/g, ' ').trim().slice(0, 80),
  });
  return { ok: true, sparks, to: friend?.name || 'your friend', stayMs: VISIT_MS };
}
