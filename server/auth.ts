import { flagged } from './safety.js';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { db, HttpError } from './db.js';

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new HttpError(503, 'Server is not configured (JWT_SECRET missing or too short).');
  return new TextEncoder().encode(s);
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function issue(userId: string) {
  return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime('60d').sign(secret());
}

const publicUser = (u: any) => ({ id: String(u._id), email: u.email, name: u.name || '' });

export async function signup(body: any) {
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  const name = String(body?.name || '').trim().slice(0, 60);
  if (flagged(name, 'social')) throw new HttpError(400, 'Please choose a different name.');
  if (!EMAIL.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');
  const users = (await db()).collection('users');
  const hash = await bcrypt.hash(password, 11);
  try {
    const r = await users.insertOne({ email, name, hash, createdAt: new Date() });
    return { token: await issue(String(r.insertedId)), user: { id: String(r.insertedId), email, name } };
  } catch (e: any) {
    if (e?.code === 11000) throw new HttpError(409, 'An account with this email already exists. Log in instead.');
    throw e;
  }
}

export async function login(body: any) {
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  const u = await (await db()).collection('users').findOne({ email });
  // same message either way so emails can't be probed
  if (!u || !(await bcrypt.compare(password, u.hash))) throw new HttpError(401, 'Email or password is incorrect.');
  return { token: await issue(String(u._id)), user: publicUser(u) };
}

export async function requireUser(req: Request): Promise<string> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw new HttpError(401, 'Please log in.');
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub || !ObjectId.isValid(payload.sub)) throw new Error('bad sub');
    return payload.sub;
  } catch {
    throw new HttpError(401, 'Your session expired. Please log in again.');
  }
}

export async function me(userId: string) {
  const u = await (await db()).collection('users').findOne({ _id: new ObjectId(userId) });
  if (!u) throw new HttpError(401, 'Account not found.');
  return { user: publicUser(u) };
}

export async function deleteAccount(userId: string) {
  const d = await db();
  await Promise.all([
    d.collection('kv').deleteMany({ userId }),
    d.collection('usage').deleteMany({ userId }),
    d.collection('friends').deleteMany({ $or: [{ a: userId }, { b: userId }] }),
    d.collection('presence').deleteMany({ userId }),
    d.collection('redemptions').deleteMany({ userId }),
    d.collection('visits').deleteMany({ $or: [{ from: userId }, { to: userId }] }),
    d.collection('blocks').deleteMany({ $or: [{ userId }, { blocked: userId }] }),
    d.collection('talkProfiles').deleteMany({ userId }),
    d.collection('talkChats').deleteMany({ $or: [{ a: userId }, { b: userId }] }),
    d.collection('users').deleteOne({ _id: new ObjectId(userId) }),
  ]);
  return { ok: true };
}
