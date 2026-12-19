import { ObjectId } from 'mongodb';
import { db, HttpError, consume } from './db.js';
import { flagged, safeName } from './safety.js';
import { addSparks } from './social.js';

/* Talk: a 20-minute private 1:1 chat with someone matched to you (not random).
   - Adults only: birth year is asked once, kept on the account and can't be changed.
   - Matching: shared interests and subjects, similar level, compatible goals. The score and the
     reasons are shown before anything is spent.
   - Cost: the person who starts pays TALK_COST Sparks. If the other person doesn't reply within a day
     or says no, the Sparks go back. Replying is free.
   - First names only; links, phone numbers, emails and @handles are blocked; the word filter runs on
     every message. Report blocks right away. Messages are deleted a day after the chat ends.
   - Both press "Keep in touch" to become friends (then the normal friend rules apply). */
export const TALK_COST = 40;
const CHAT_MS = 20 * 60_000;
const WAIT_MS = 24 * 3600_000; // how long an invite waits for a reply
const KEEP_MS = 24 * 3600_000; // messages are kept this long after the chat ends
const STARTS_PER_DAY = 4;
const MIN_AGE = 18;

export const INTERESTS = ['business', 'finance', 'tech', 'coding', 'design', 'medicine', 'law', 'engineering', 'science', 'languages', 'writing', 'art', 'music', 'sports', 'gaming', 'books', 'films', 'travel', 'cooking', 'psychology', 'startups', 'productivity', 'adhd'];
export const GOALS = ['pass-exam', 'study-buddy', 'stay-focused', 'practice-english', 'practice-arabic', 'career', 'share-tips', 'make-friends'];
const LEVELS = ['school', 'uni-1', 'uni-2', 'uni-3', 'uni-4', 'masters', 'phd', 'work'];
const OPENERS = {
  en: ['What’s the one topic you keep putting off?', 'What helps you actually start studying?', 'What are you working toward this month?', 'What’s a study trick that really works for you?', 'Which subject surprised you the most?', 'What does a good study day look like for you?'],
  ar: ['شو الموضوع اللي دايماً بتأجله؟', 'شو اللي بيساعدك تبلّش تدرس فعلاً؟', 'شو هدفك هالشهر؟', 'شو حيلة دراسة بتنفع معك؟', 'أي مادة فاجأتك أكثر شي؟', 'كيف بيكون يوم الدراسة المثالي عندك؟'],
};

const oid = (id: string) => {
  try { return new ObjectId(id); } catch { throw new HttpError(400, 'Invalid id.'); }
};
const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);
const firstName = (n: string) => safeName(String(n || '').trim().split(/\s+/)[0] || 'Friend', 'Friend').slice(0, 20);
const list = (v: any, allowed: string[], max: number) => (Array.isArray(v) ? [...new Set(v.map(String).filter((x) => allowed.includes(x)))].slice(0, max) : []);
const STOP = new Set(['final', 'finals', 'exam', 'exams', 'midterm', 'midterms', 'course', 'class', 'the', 'and', 'for', 'intro', 'introduction', 'basics', 'level', 'year', 'study', 'studying', 'مادة', 'امتحان', 'فاينل', 'ميد', 'مقدمة']);
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

let indexed = false;
async function cols() {
  const d = await db();
  if (!indexed) {
    indexed = true;
    await Promise.all([
      d.collection('talkProfiles').createIndex({ userId: 1 }, { unique: true }),
      d.collection('talkProfiles').createIndex({ open: 1, seenAt: -1 }),
      d.collection('talkChats').createIndex({ a: 1, status: 1 }),
      d.collection('talkChats').createIndex({ b: 1, status: 1 }),
      d.collection('talkChats').createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
    ]).catch(() => { indexed = false; });
  }
  return { users: d.collection('users'), profiles: d.collection('talkProfiles'), chats: d.collection('talkChats'), blocks: d.collection('blocks'), friends: d.collection('friends') };
}

/* ---------- message safety ---------- */
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|me|co|app|gg|ly|link|xyz|info|ru|tk|shop|site|online)\b|t\.me|wa\.me|discord\.gg)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const HANDLE = /(^|\s)@[a-z0-9_.]{3,}/i;
const toLatinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const PHONE = (s: string) => (toLatinDigits(s).replace(/[\s\-().+]/g, '').match(/\d{7,}/) !== null);
const CONTACT_WORDS = /\b(snap(chat)?|insta(gram)?|whats ?app|telegram|tiktok|kik|discord)\b|سناب|انستا|واتس|تلغرام|تيك ?توك/i;
export function messageProblem(text: string): string | null {
  if (!text) return 'Write something first.';
  if (text.length > 500) return 'Keep messages under 500 characters.';
  if (LINK.test(text) || EMAIL.test(text)) return 'Links and emails can’t be shared in Talk. Keep it to first names and studying.';
  if (PHONE(text)) return 'Phone numbers can’t be shared in Talk.';
  if (HANDLE.test(text) || CONTACT_WORDS.test(text)) return 'Social accounts can’t be shared in Talk. Press “Keep in touch” instead.';
  if (flagged(text, 'social')) return 'That message can’t be sent. Please keep it kind.';
  return null;
}

/* ---------- account / age ---------- */
async function account(userId: string) {
  const { users } = await cols();
  const u = await users.findOne({ _id: oid(userId) }, { projection: { name: 1, birthYear: 1 } });
  if (!u) throw new HttpError(404, 'Account not found.');
  return u;
}
const ageOf = (by?: number) => (by ? new Date().getUTCFullYear() - by : 0);
const isAdult = (by?: number) => ageOf(by) >= MIN_AGE;

/* ---------- profile ---------- */
function cleanProfile(body: any) {
  const subjects = String(body?.subjects || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const field = String(body?.field || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (flagged(subjects, 'social') || flagged(field, 'social') || messageProblem(subjects + ' ' + field)?.match(/Links|Phone|Social/)) throw new HttpError(400, 'Please change what you wrote in your profile.');
  return {
    level: LEVELS.includes(body?.level) ? body.level : 'uni-1',
    field,
    subjects,
    interests: list(body?.interests, INTERESTS, 8),
    goals: list(body?.goals, GOALS, 4),
    langs: list(body?.langs, ['en', 'ar'], 2).length ? list(body?.langs, ['en', 'ar'], 2) : ['en'],
    open: body?.open !== false,
  };
}

async function refundExpired(userId: string) {
  const { chats } = await cols();
  const stale = await chats.find({ $or: [{ a: userId }, { b: userId }], status: 'pending', createdAt: { $lt: new Date(Date.now() - WAIT_MS) } }).toArray();
  for (const c of stale) {
    const r = await chats.updateOne({ _id: c._id, status: 'pending' }, { $set: { status: 'expired', endedAt: new Date(), expireAt: new Date(Date.now() + KEEP_MS) } });
    if (r.modifiedCount) await addSparks(c.from, c.cost, 'talk.refund').catch(() => {});
  }
  // finish chats whose 20 minutes are over
  await chats.updateMany({ $or: [{ a: userId }, { b: userId }], status: 'active', endsAt: { $lt: new Date() } }, [{ $set: { status: 'ended', endedAt: '$endsAt', expireAt: { $add: ['$endsAt', KEEP_MS] } } }]);
}

/** GET talk: your Talk status, profile, invites and chats. */
export async function home(userId: string) {
  const u = await account(userId);
  const { profiles, chats } = await cols();
  if (!u.birthYear) return { step: 'age', cost: TALK_COST, minAge: MIN_AGE };
  if (!isAdult(u.birthYear)) return { step: 'under', minAge: MIN_AGE };
  const p = await profiles.findOne({ userId }, { projection: { _id: 0, userId: 0 } });
  if (!p) return { step: 'profile', cost: TALK_COST, name: firstName(u.name), options: { interests: INTERESTS, goals: GOALS, levels: LEVELS } };
  await refundExpired(userId);
  await profiles.updateOne({ userId }, { $set: { seenAt: new Date() } });
  const rows = await chats.find({ $or: [{ a: userId }, { b: userId }], status: { $in: ['pending', 'active', 'ended', 'declined', 'expired', 'cancelled'] } }).sort({ createdAt: -1 }).limit(20).toArray();
  return { step: 'ready', cost: TALK_COST, name: firstName(u.name), profile: p, options: { interests: INTERESTS, goals: GOALS, levels: LEVELS }, chats: rows.map((c) => view(c, userId)) };
}

export async function setAge(userId: string, body: any) {
  const by = Math.floor(Number(body?.birthYear));
  const now = new Date().getUTCFullYear();
  if (!by || by < now - 100 || by > now - 5) throw new HttpError(400, 'Enter the year you were born.');
  if (!body?.confirm) throw new HttpError(400, 'Please confirm your birth year is correct.');
  const { users } = await cols();
  await users.updateOne({ _id: oid(userId), birthYear: { $exists: false } }, { $set: { birthYear: by } }); // set once
  return home(userId);
}

export async function saveProfile(userId: string, body: any) {
  const u = await account(userId);
  if (!isAdult(u.birthYear)) throw new HttpError(403, 'Talk is for people 18 and older.');
  const { profiles } = await cols();
  const p = cleanProfile(body);
  if (p.interests.length < 2) throw new HttpError(400, 'Pick at least 2 interests so we can match you well.');
  if (!p.goals.length) throw new HttpError(400, 'Pick at least one goal.');
  await profiles.updateOne({ userId }, { $set: { ...p, userId, name: firstName(u.name), updatedAt: new Date(), seenAt: new Date() } }, { upsert: true });
  return home(userId);
}

/* ---------- matching ---------- */
const levelRank = (l: string) => LEVELS.indexOf(l);
export function score(me: any, them: any) {
  const reasons: { k: string; v?: string }[] = [];
  const shared = me.interests.filter((x: string) => them.interests.includes(x));
  const union = new Set([...me.interests, ...them.interests]).size || 1;
  let s = (shared.length / union) * 35 + Math.min(shared.length, 3) * 3;
  if (shared.length) reasons.push({ k: 'interests', v: shared.slice(0, 3).join(',') });
  const mw = new Set(words(`${me.subjects} ${me.field}`)), tw = words(`${them.subjects} ${them.field}`);
  const sw = [...new Set(tw.filter((w) => mw.has(w)))];
  if (sw.length) { s += Math.min(20, sw.length * 10); reasons.push({ k: 'subjects', v: sw.slice(0, 2).join(', ') }); }
  const d = Math.abs(levelRank(me.level) - levelRank(them.level));
  if (me.level === 'work' || them.level === 'work') { if (me.level === them.level) { s += 18; reasons.push({ k: 'level', v: me.level }); } }
  else if (d === 0) { s += 20; reasons.push({ k: 'level', v: me.level }); }
  else if (d === 1) { s += 10; reasons.push({ k: 'near', v: them.level }); }
  const g = me.goals.filter((x: string) => them.goals.includes(x));
  if (g.length) { s += Math.min(20, g.length * 12); reasons.push({ k: 'goals', v: g.slice(0, 2).join(',') }); }
  return { score: Math.min(99, Math.round(s)), reasons };
}

export async function matches(userId: string) {
  const u = await account(userId);
  if (!isAdult(u.birthYear)) throw new HttpError(403, 'Talk is for people 18 and older.');
  const { profiles, blocks, chats, friends, users } = await cols();
  const me = await profiles.findOne({ userId });
  if (!me) throw new HttpError(400, 'Set up your Talk profile first.');
  const [bl, mine, fr] = await Promise.all([
    blocks.find({ $or: [{ userId }, { blocked: userId }] }).toArray(),
    chats.find({ $or: [{ a: userId }, { b: userId }], createdAt: { $gt: new Date(Date.now() - 7 * 86400_000) } }).toArray(),
    friends.find({ $or: [{ a: userId }, { b: userId }] }).toArray(),
  ]);
  const skip = new Set<string>([userId, ...bl.map((b) => (b.userId === userId ? b.blocked : b.userId)), ...mine.flatMap((c) => [c.a, c.b]), ...fr.flatMap((f) => [f.a, f.b])]);
  const pool = await profiles.find({ open: true, userId: { $nin: [...skip] }, langs: { $in: me.langs }, seenAt: { $gt: new Date(Date.now() - 21 * 86400_000) } }).sort({ seenAt: -1 }).limit(400).toArray();
  // adults only, checked again on the account
  const adults = new Set((await users.find({ _id: { $in: pool.map((p) => oid(p.userId)) } }, { projection: { birthYear: 1 } }).toArray()).filter((x) => isAdult(x.birthYear)).map((x) => String(x._id)));
  const ranked = pool.filter((p) => adults.has(p.userId)).map((p) => ({ p, ...score(me, p) })).filter((x) => x.score >= 30).sort((x, y) => y.score - x.score).slice(0, 5);
  return {
    cost: TALK_COST,
    matches: ranked.map(({ p, score: sc, reasons }) => ({ id: p.userId, name: p.name, level: p.level, field: p.field, score: sc, reasons })),
  };
}

/* ---------- chats ---------- */
function view(c: any, userId: string) {
  const mine = c.a === userId ? 'a' : 'b';
  const other = mine === 'a' ? 'b' : 'a';
  return {
    id: String(c._id), otherId: c[other], status: c.status, iStarted: c.from === userId, name: c.names?.[other] || 'Friend', score: c.score, reasons: c.reasons || [],
    opener: c.opener, cost: c.cost, createdAt: +c.createdAt, endsAt: c.endsAt ? +c.endsAt : null,
    keep: { me: !!c.keep?.[mine], them: !!c.keep?.[other] }, friends: !!c.friends,
    msgs: (c.msgs || []).map((m: any) => ({ me: m.from === userId, text: m.text, ts: m.ts })),
  };
}

async function chatFor(userId: string, id: string) {
  const { chats } = await cols();
  const c = await chats.findOne({ _id: oid(id) });
  if (!c || (c.a !== userId && c.b !== userId)) throw new HttpError(404, 'Chat not found.');
  return c;
}

export async function start(userId: string, body: any) {
  const toId = String(body?.id || '');
  oid(toId);
  if (toId === userId) throw new HttpError(400, 'Pick someone else.');
  const { profiles, chats, blocks, users } = await cols();
  const [u, me, them, themAcct] = await Promise.all([account(userId), profiles.findOne({ userId }), profiles.findOne({ userId: toId, open: true }), users.findOne({ _id: oid(toId) }, { projection: { birthYear: 1 } })]);
  if (!isAdult(u.birthYear) || !me) throw new HttpError(403, 'Set up Talk first.');
  if (!them || !isAdult(themAcct?.birthYear)) throw new HttpError(404, 'This person isn’t available right now.');
  if (await blocks.findOne({ $or: [{ userId, blocked: toId }, { userId: toId, blocked: userId }] })) throw new HttpError(404, 'This person isn’t available right now.');
  const [a, b] = pair(userId, toId);
  if (await chats.findOne({ a, b, status: { $in: ['pending', 'active'] } })) throw new HttpError(409, 'You already have a chat with this person.');
  const open = await chats.countDocuments({ from: userId, status: 'pending' });
  if (open >= 3) throw new HttpError(429, 'Wait for a reply from your other invites first.');
  await refundExpired(userId);
  await consume(userId, 'talkStart', 1, STARTS_PER_DAY);
  const { score: sc, reasons } = score(me, them);
  const common = me.langs.filter((l: string) => them.langs.includes(l));
  const lang: 'en' | 'ar' = common.includes(body?.lang) ? body.lang : (common[0] || 'en');
  const list = OPENERS[lang];
  const opener = list[Math.floor(Math.random() * list.length)];
  const sparks = await addSparks(userId, -TALK_COST, 'talk.start');
  const names = { [a === userId ? 'a' : 'b']: firstName(u.name), [a === userId ? 'b' : 'a']: them.name };
  const r = await chats.insertOne({ a, b, from: userId, to: toId, status: 'pending', cost: TALK_COST, opener, score: sc, reasons, names, msgs: [], keep: {}, createdAt: new Date(), expireAt: new Date(Date.now() + 30 * 86400_000) }); // refunded lazily, so keep it a while
  return { ok: true, sparks, chat: view(await chats.findOne({ _id: r.insertedId }), userId) };
}

export async function get(userId: string, id: string) {
  await refundExpired(userId);
  return { chat: view(await chatFor(userId, id), userId) };
}

export async function send(userId: string, id: string, body: any) {
  const text = String(body?.text || '').replace(/\s+/g, ' ').trim();
  const problem = messageProblem(text);
  if (problem) throw new HttpError(400, problem);
  await consume(userId, 'talkMsg', 1, 300);
  const { chats } = await cols();
  const c = await chatFor(userId, id);
  const now = Date.now();
  if (c.status === 'pending') {
    if (c.from === userId) { // the starter can leave one first message with the invite
      if ((c.msgs || []).length >= 1) throw new HttpError(409, 'Wait for them to reply.');
    } else { // the reply starts the 20 minutes
      await chats.updateOne({ _id: c._id, status: 'pending' }, { $set: { status: 'active', startedAt: new Date(now), endsAt: new Date(now + CHAT_MS), expireAt: new Date(now + CHAT_MS + KEEP_MS) } });
    }
  } else if (c.status !== 'active' || (c.endsAt && +c.endsAt < now)) throw new HttpError(409, 'This chat has ended.');
  const msgs = c.msgs || [];
  const last = [...msgs].reverse().find((m: any) => m.from === userId);
  if (last && now - last.ts < 700) throw new HttpError(429, 'Slow down a little.');
  if (msgs.length >= 300) throw new HttpError(409, 'This chat is full.');
  await chats.updateOne({ _id: c._id }, { $push: { msgs: { from: userId, text, ts: now } } as any });
  return get(userId, id);
}

export async function decline(userId: string, id: string) {
  const { chats } = await cols();
  const c = await chatFor(userId, id);
  if (c.status !== 'pending' || c.from === userId) throw new HttpError(409, 'Nothing to decline.');
  const r = await chats.updateOne({ _id: c._id, status: 'pending' }, { $set: { status: 'declined', endedAt: new Date(), expireAt: new Date(Date.now() + KEEP_MS) } });
  if (r.modifiedCount) await addSparks(c.from, c.cost, 'talk.refund').catch(() => {});
  return { ok: true };
}

/** Cancel your own invite before they reply: Sparks come back. */
export async function cancel(userId: string, id: string) {
  const { chats } = await cols();
  const c = await chatFor(userId, id);
  if (c.status !== 'pending' || c.from !== userId) throw new HttpError(409, 'This invite can’t be cancelled.');
  const r = await chats.updateOne({ _id: c._id, status: 'pending' }, { $set: { status: 'cancelled', endedAt: new Date(), expireAt: new Date(Date.now() + KEEP_MS) } });
  const sparks = r.modifiedCount ? await addSparks(userId, c.cost, 'talk.refund') : undefined;
  return { ok: true, sparks };
}

export async function end(userId: string, id: string) {
  const { chats } = await cols();
  const c = await chatFor(userId, id);
  if (c.status === 'active') await chats.updateOne({ _id: c._id, status: 'active' }, { $set: { status: 'ended', endedAt: new Date(), endsAt: new Date(), expireAt: new Date(Date.now() + KEEP_MS) } });
  return get(userId, id);
}

/** Both press "Keep in touch" → you become friends (normal friend rules from then on). */
export async function keep(userId: string, id: string) {
  const { chats, friends, blocks } = await cols();
  const c = await chatFor(userId, id);
  if (!['active', 'ended'].includes(c.status) || !(c.msgs || []).some((m: any) => m.from !== c.from)) throw new HttpError(409, 'You can do this after you’ve talked.');
  const side = c.a === userId ? 'a' : 'b';
  const after = await chats.findOneAndUpdate({ _id: c._id }, { $set: { [`keep.${side}`]: true } }, { returnDocument: 'after' });
  if (after?.keep?.a && after?.keep?.b && !after.friends) {
    if (await blocks.findOne({ $or: [{ userId: c.a, blocked: c.b }, { userId: c.b, blocked: c.a }] })) return get(userId, id);
    await friends.updateOne({ a: c.a, b: c.b }, { $set: { status: 'accepted', acceptedAt: new Date() }, $setOnInsert: { a: c.a, b: c.b, requestedBy: c.from, createdAt: new Date(), via: 'talk' } }, { upsert: true });
    await chats.updateOne({ _id: c._id }, { $set: { friends: true } });
  }
  return get(userId, id);
}

/** Stop or start being shown to others. */
export async function setOpen(userId: string, body: any) {
  const { profiles } = await cols();
  await profiles.updateOne({ userId }, { $set: { open: body?.open !== false } });
  return home(userId);
}

export async function deleteAll(userId: string) {
  const { profiles, chats } = await cols();
  await Promise.all([profiles.deleteMany({ userId }), chats.deleteMany({ $or: [{ a: userId }, { b: userId }] })]);
}
