import { ObjectId } from 'mongodb';
import { randomInt } from 'crypto';
import { db, HttpError, consume } from './db.js';
import { flagged, safeName } from './safety.js';

/* Friends and desktop visits.
   - Friends only: you add someone by their friend code, they accept.
   - Visits knock first: the friend chooses "Let in" or "Not now". Nothing arrives without their yes.
   - A visit holds 12 Sparks from the visitor; if let in, the friend gets a 3 Sparks gift.
     If declined or unanswered, the visitor gets the 12 Sparks back.
   - Never while the friend is focusing, asleep, offline or has visits turned off.
   - Daily caps: 3 visits sent, 2 to the same friend, 6 received. */
export const VISIT_COST = 12;
export const VISIT_GIFT = 3;
const SENT_PER_DAY = 3, SAME_FRIEND_PER_DAY = 2, RECEIVED_PER_DAY = 6;
const ONLINE_MS = 3 * 60_000; // presence heartbeat every minute; 3 missed = offline
const VISIT_MS = 2 * 60_000; // how long a visitor stays
const KNOCK_MS = 3 * 60_000; // how long a knock waits for an answer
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
      d.collection('redemptions').createIndex({ userId: 1, code: 1 }, { unique: true }),
      d.collection('codeOwners').createIndex({ code: 1 }, { unique: true }),
      d.collection('blocks').createIndex({ userId: 1, blocked: 1 }, { unique: true }),
      d.collection('blocks').createIndex({ blocked: 1 }),
      d.collection('reports').createIndex({ createdAt: -1 }),
    ]).catch(() => { indexed = false; });
  }
  return { users: d.collection('users'), friends: d.collection('friends'), presence: d.collection('presence'), visits: d.collection('visits'), kv: d.collection('kv'), blocks: d.collection('blocks'), reports: d.collection('reports') };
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
export async function addSparks(userId: string, amount: number, reason: string) {
  const { kv } = await cols();
  for (let i = 0; i < 4; i++) {
    const doc = await kv.findOne({ userId, key: 'rewards' });
    let r: any = {};
    try { r = doc ? JSON.parse(doc.json) : {}; } catch { r = {}; }
    const sparks = Number(r.sparks) || 0;
    if (amount < 0 && sparks + amount < 0) throw new HttpError(402, reason === 'visit.sent' ? `You need ${-amount} Sparks for a visit. You have ${sparks}.` : `You need ${-amount} Sparks for this. You have ${sparks}.`);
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
  const viaTalk = new Set(rows.filter((r) => r.via === 'talk').map(otherOf));
  const nameOf = (id: string) => {
    const n = safeName(people.find((p) => String(p._id) === id)?.name || 'Friend', 'Friend');
    return viaTalk.has(id) ? n.split(/\s+/)[0] : n; // met through Talk: first name only
  };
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
      return { id, name: nameOf(id), companion: safeName(p?.companion || 'Rafiq', 'Rafiq'), status: statusOf(id), visitedToday: sentToday.filter((v) => v.to === id).length };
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
  const { blocks } = await cols();
  if (await blocks.findOne({ $or: [{ userId, blocked: otherId }, { userId: otherId, blocked: userId }] })) throw new HttpError(404, 'No one has that friend code. Check it and try again.');
  const [a, b] = pair(userId, otherId);
  const existing = await friends.findOne({ a, b });
  const otherName = safeName(other.name || 'Friend', 'Friend');
  if (existing?.status === 'accepted') return { ok: true, status: 'accepted', name: otherName };
  if (existing && existing.requestedBy !== userId) { // they already asked you: accept
    await friends.updateOne({ a, b }, { $set: { status: 'accepted', acceptedAt: new Date() } });
    return { ok: true, status: 'accepted', name: otherName };
  }
  await friends.updateOne({ a, b }, { $setOnInsert: { a, b, requestedBy: userId, status: 'pending', createdAt: new Date() } }, { upsert: true });
  return { ok: true, status: 'pending', name: otherName };
}

export async function respondFriend(userId: string, body: any, accept: boolean) {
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

/** POST friends/report {id, reason, note}: blocks them right away (no friendship, no visits, no
    re-adding either way) and saves the report for the app owner to review. */
const REASONS = ['inappropriate', 'bullying', 'spam', 'other'];
export async function report(userId: string, body: any) {
  await consume(userId, 'report', 1, 10);
  const otherId = String(body?.id || '');
  oid(otherId);
  if (otherId === userId) throw new HttpError(400, 'You can’t report yourself.');
  const { users, friends, visits, blocks, reports } = await cols();
  const [a, b] = pair(userId, otherId);
  const row = await friends.findOne({ a, b });
  const visited = row ? null : await visits.findOne({ $or: [{ from: otherId, to: userId }, { from: userId, to: otherId }] });
  const chats = (await db()).collection('talkChats');
  const talked = row || visited ? null : await chats.findOne({ a, b });
  if (!row && !visited && !talked) throw new HttpError(404, 'You can only report people you’re connected with.');
  const [me, them] = await Promise.all([
    users.findOne({ _id: oid(userId) }, { projection: { name: 1, email: 1 } }),
    users.findOne({ _id: oid(otherId) }, { projection: { name: 1, email: 1 } }),
  ]);
  const recent: any[] = await visits.find({ from: otherId, to: userId }).sort({ createdAt: -1 }).limit(5).project({ message: 1, createdAt: 1, _id: 0 }).toArray();
  const lastChat = await chats.find({ a, b }).sort({ createdAt: -1 }).limit(1).next();
  if (lastChat) recent.push(...(lastChat.msgs || []).slice(-20).map((m: any) => ({ talk: true, mine: m.from === userId, message: m.text, createdAt: new Date(m.ts) })));
  await reports.insertOne({
    createdAt: new Date(), status: 'new',
    reason: REASONS.includes(body?.reason) ? body.reason : 'other',
    note: String(body?.note || '').replace(/\s+/g, ' ').trim().slice(0, 300),
    from: { id: userId, name: me?.name || '', email: me?.email || '' },
    about: { id: otherId, name: them?.name || '', email: them?.email || '' },
    recentMessages: recent,
  });
  await Promise.all([
    blocks.updateOne({ userId, blocked: otherId }, { $setOnInsert: { userId, blocked: otherId, createdAt: new Date() } }, { upsert: true }),
    friends.deleteOne({ a, b }),
    visits.updateMany({ from: otherId, to: userId, status: { $in: ['sent', 'knocking'] } }, { $set: { status: 'blocked' } }),
    chats.updateMany({ a, b, status: { $in: ['pending', 'active'] } }, { $set: { status: 'ended', endedAt: new Date(), endsAt: new Date(), expireAt: new Date(Date.now() + 30 * 86400_000), reported: true } }),
  ]);
  return { ok: true };
}

/** Desktop heartbeat (every minute): says if you can be visited and collects visits waiting for you. */
export async function heartbeat(userId: string, body: any) {
  const { presence, visits } = await cols();
  const busy = ['focus', 'sleep'].includes(body?.busy) ? body.busy : null;
  await presence.updateOne(
    { userId },
    { $set: { userId, at: Date.now(), busy, away: !!body?.away, allowVisits: body?.allowVisits !== false, companion: safeName(String(body?.companion || 'Rafiq').slice(0, 20), 'Rafiq'), look: sanitizeLook(body?.look), outfit: String(body?.outfit || 'usual').slice(0, 20) } },
    { upsert: true },
  );
  // knocks waiting for me (shown once; I answer with visits/respond)
  const knocking = await visits.find({ to: userId, status: 'sent', createdAt: { $gt: new Date(Date.now() - KNOCK_MS) } }).sort({ createdAt: 1 }).limit(1).toArray();
  if (knocking.length) await visits.updateMany({ _id: { $in: knocking.map((v) => v._id) } }, { $set: { status: 'knocking', knockedAt: new Date() } });
  // my own visits that have an outcome: unanswered ones expire and are refunded
  const mine = await visits.find({ from: userId, status: { $in: ['sent', 'knocking', 'accepted', 'declined'] }, reported: { $ne: true } }).toArray();
  const returned: any[] = [];
  for (const v of mine) {
    const age = Date.now() - new Date(v.createdAt).getTime();
    if ((v.status === 'sent' || v.status === 'knocking') && age > KNOCK_MS + 30_000) {
      const r = await visits.updateOne({ _id: v._id, status: v.status }, { $set: { status: 'expired', reported: true } });
      if (r.modifiedCount) { await addSparks(userId, VISIT_COST, 'visit.refund').catch(() => {}); returned.push({ id: String(v._id), to: v.toName, status: 'expired', refund: VISIT_COST }); }
    } else if (v.status === 'declined') {
      await visits.updateOne({ _id: v._id }, { $set: { reported: true } });
      returned.push({ id: String(v._id), to: v.toName, status: 'declined', refund: VISIT_COST });
    } else if (v.status === 'accepted' && Date.now() - new Date(v.acceptedAt).getTime() > VISIT_MS) {
      await visits.updateOne({ _id: v._id }, { $set: { status: 'done', reported: true } });
      returned.push({ id: String(v._id), to: v.toName, status: 'done' });
    }
  }
  return {
    visitors: knocking.map((v) => ({ id: String(v._id), name: v.fromName, companion: v.companion, look: v.look, outfit: v.outfit, message: v.message, gift: v.gift, stayMs: VISIT_MS, knockMs: KNOCK_MS })),
    returned,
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
  if (flagged(String(body?.message || ''), 'social')) throw new HttpError(400, 'Please keep your message kind. Try different words.');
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
    visits.countDocuments({ $or: [{ from: userId }, { to }], status: { $in: ['sent', 'knocking', 'accepted'] }, createdAt: { $gt: new Date(Date.now() - KNOCK_MS - VISIT_MS) } }),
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
  const sparks = await addSparks(userId, -VISIT_COST, 'visit.sent'); // held; refunded if not let in
  await visits.insertOne({
    from: userId, to, day, status: 'sent', createdAt: new Date(), gift: VISIT_GIFT,
    fromName: safeName(me?.name || 'Your friend', 'Your friend'), toName: safeName(friend?.name || 'your friend', 'your friend'),
    companion: safeName(mine?.companion || 'Rafiq', 'Rafiq'), look: mine?.look || null, outfit: mine?.outfit || 'usual',
    message: String(body?.message || '').replace(/\s+/g, ' ').trim().slice(0, 80),
  });
  return { ok: true, sparks, to: friend?.name || 'your friend', stayMs: VISIT_MS, knockMs: KNOCK_MS };
}

/** POST visits/respond {id, accept}: the friend being visited lets the visitor in (gift 3 Sparks) or not (visitor refunded). */
export async function respondVisit(userId: string, body: any) {
  const id = String(body?.id || '');
  const { visits } = await cols();
  const v = await visits.findOne({ _id: oid(id), to: userId });
  if (!v) throw new HttpError(404, 'This visit is not waiting any more.');
  if (!['sent', 'knocking'].includes(v.status)) return { ok: true, status: v.status };
  const accept = !!body?.accept;
  const r = await visits.updateOne({ _id: v._id, status: v.status }, { $set: accept ? { status: 'accepted', acceptedAt: new Date() } : { status: 'declined', declinedAt: new Date() } });
  if (!r.modifiedCount) return { ok: true, status: 'changed' };
  if (accept) await addSparks(userId, v.gift || VISIT_GIFT, 'visit.gift');
  else await addSparks(v.from, VISIT_COST, 'visit.refund').catch(() => {});
  return { ok: true, status: accept ? 'accepted' : 'declined', gift: accept ? v.gift || VISIT_GIFT : 0 };
}

/* ---------- gift codes, set by the owner in Vercel as RAFIQ_GIFT_CODES (never in the public repo):
   "CODE=50"         -> every account can use it once (codes for users)
   "CODE=500:mine"   -> a lifetime code: the first account to use it owns it and can reuse it any
                        time (at most once a minute); nobody else can use it
   Several codes are separated by commas: "WELCOME50=50,BATOOL-XXXX=500:mine" ---------- */
function giftTable() {
  const out: Record<string, { amount: number; lifetime: boolean }> = {};
  for (const part of String(process.env.RAFIQ_GIFT_CODES || '').split(',')) {
    const [c, v] = part.trim().split('=');
    if (!c || !v) continue;
    const [n, mode] = v.split(':');
    out[c.trim().toUpperCase()] = { amount: Math.max(0, Math.min(10000, Number(n) || 0)), lifetime: (mode || '').trim().toLowerCase() === 'mine' };
  }
  return out;
}
export async function redeem(userId: string, body: any) {
  await consume(userId, 'friendAdd', 1, 20); // also slows down guessing
  const code = String(body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const g = giftTable()[code];
  if (!code || !g || !g.amount) throw new HttpError(404, 'That code isn’t valid.');
  await cols(); // makes sure the unique indexes exist before the first redemption
  const d = await db();
  if (g.lifetime) {
    const owners = d.collection('codeOwners');
    await owners.updateOne({ code }, { $setOnInsert: { code, userId, at: new Date() } }, { upsert: true }).catch((e: any) => { if (e?.code !== 11000) throw e; });
    const own = await owners.findOne({ code });
    if (own?.userId !== userId) throw new HttpError(403, 'This code belongs to another account.');
    const r = await owners.updateOne({ code, $or: [{ last: { $exists: false } }, { last: { $lt: new Date(Date.now() - 60_000) } }] }, { $set: { last: new Date() } });
    if (!r.modifiedCount) throw new HttpError(429, 'Give it a minute before using your code again.');
  } else {
    try {
      await d.collection('redemptions').insertOne({ userId, code, amount: g.amount, at: new Date() });
    } catch (e: any) {
      if (e?.code === 11000) throw new HttpError(409, 'You already used this code.');
      throw e;
    }
  }
  const sparks = await addSparks(userId, g.amount, 'gift.code');
  return { ok: true, amount: g.amount, sparks };
}
