import { HttpError, consume } from './db.js';
import * as auth from './auth.js';
import * as sync from './sync.js';
import * as claude from './claude.js';
import * as voice from './voice.js';
import * as social from './social.js';
import * as talk from './talk.js';

const limits = () => ({
  ai: Number(process.env.AI_DAILY_LIMIT) || 80,
  tts: Number(process.env.TTS_DAILY_CHARS) || 6000,
  stt: Number(process.env.STT_DAILY_LIMIT) || 40,
});

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } });

const body = async (req: Request) => {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, 'Invalid request body.');
  }
};

/** Single entry point for every /api/* route (keeps cold starts to one function). */
export async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const [a, b] = path.split('/');
  const m = req.method;
  try {
    if (path === 'geo' && m === 'GET') { // rough city for weather, from Vercel's own location headers; nothing is stored
      const h = (k: string) => req.headers.get(k) || '';
      const lat = Number(h('x-vercel-ip-latitude')), lon = Number(h('x-vercel-ip-longitude'));
      let name = ''; try { name = decodeURIComponent(h('x-vercel-ip-city')); } catch {}
      return json(Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? { name: name || 'Your city', lat, lon, country: h('x-vercel-ip-country') } : { name: null });
    }
    if (path === 'health' && m === 'GET')
      return json({ ok: true, ai: claude.provider(), voice: voice.ttsConfigured(), db: !!process.env.MONGODB_URI });
    if (path === 'auth/signup' && m === 'POST') return json(await auth.signup(await body(req)));
    if (path === 'auth/login' && m === 'POST') return json(await auth.login(await body(req)));

    const userId = await auth.requireUser(req);
    if (path === 'me' && m === 'GET') return json(await auth.me(userId));
    if (path === 'me' && m === 'DELETE') return json(await auth.deleteAccount(userId));
    if (a === 'sync') {
      if (m === 'GET' && !b) return json(await sync.list(userId));
      if (m === 'PUT' && b) return json(await sync.put(userId, b, await body(req)));
      if (m === 'DELETE') return json(await sync.remove(userId, b));
    }
    if (path === 'agent' && m === 'POST') {
      await consume(userId, 'ai', 1, limits().ai);
      return json(await claude.agent(await body(req)));
    }
    if (path === 'ai' && m === 'POST') {
      await consume(userId, 'ai', 1, limits().ai);
      return json(await claude.complete(await body(req)));
    }
    if (path === 'tts' && m === 'POST') {
      const bd = await body(req);
      await consume(userId, 'ttsChars', String(bd?.text || '').length, limits().tts);
      const r = await voice.tts(bd);
      Object.entries(CORS).forEach(([k, v]) => r.headers.set(k, v));
      return r;
    }
    if (a === 'friends') {
      if (m === 'GET' && !b) return json(await social.list(userId));
      if (m === 'POST' && b === 'add') return json(await social.add(userId, await body(req)));
      if (m === 'POST' && b === 'accept') return json(await social.respondFriend(userId, await body(req), true));
      if (m === 'POST' && b === 'decline') return json(await social.respondFriend(userId, await body(req), false));
      if (m === 'POST' && b === 'report') return json(await social.report(userId, await body(req)));
      if (m === 'DELETE' && b) return json(await social.remove(userId, b));
    }
    if (a === 'talk') {
      const [, , c, d] = path.split('/'); // talk/chat/:id/:action
      if (m === 'GET' && !b) return json(await talk.home(userId));
      if (m === 'POST' && b === 'age') return json(await talk.setAge(userId, await body(req)));
      if (m === 'POST' && b === 'profile') return json(await talk.saveProfile(userId, await body(req)));
      if (m === 'POST' && b === 'open') return json(await talk.setOpen(userId, await body(req)));
      if (m === 'GET' && b === 'matches') return json(await talk.matches(userId));
      if (m === 'POST' && b === 'start') return json(await talk.start(userId, await body(req)));
      if (b === 'chat' && c) {
        if (m === 'GET' && !d) return json(await talk.get(userId, c));
        if (m === 'POST' && d === 'send') return json(await talk.send(userId, c, await body(req)));
        if (m === 'POST' && d === 'decline') return json(await talk.decline(userId, c));
        if (m === 'POST' && d === 'cancel') return json(await talk.cancel(userId, c));
        if (m === 'POST' && d === 'end') return json(await talk.end(userId, c));
        if (m === 'POST' && d === 'keep') return json(await talk.keep(userId, c));
      }
    }
    if (path === 'presence' && m === 'POST') return json(await social.heartbeat(userId, await body(req)));
    if (path === 'visits' && m === 'POST') return json(await social.visit(userId, await body(req)));
    if (path === 'visits/respond' && m === 'POST') return json(await social.respondVisit(userId, await body(req)));
    if (path === 'rewards/redeem' && m === 'POST') return json(await social.redeem(userId, await body(req)));
    if (path === 'look' && m === 'POST') {
      await consume(userId, 'ai', 2, limits().ai);
      return json(await claude.look(await body(req)));
    }
    if (path === 'stt' && m === 'POST') {
      await consume(userId, 'stt', 1, limits().stt);
      return json(await voice.stt(req));
    }
    return json({ error: 'Not found.' }, 404);
  } catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('[api]', path, e?.message || e);
    return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  }
}
