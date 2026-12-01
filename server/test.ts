// Backend smoke test: MONGODB_URI=... npm run test:api
// Runs against MONGODB_URI using a separate "rafiq_test" database. AI keys are unset on purpose.
if (!process.env.MONGODB_URI) {
  console.log('Set MONGODB_URI to run the API tests.');
  process.exit(0);
}
process.env.MONGODB_DB = 'rafiq_test';
process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret-123';
delete process.env.ANTHROPIC_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.ELEVENLABS_API_KEY;
const { handle } = await import('./router.js');

const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const r = await handle(new Request('http://x/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }));
  return { status: r.status, data: await r.json().catch(() => null) };
};
let fails = 0;
const check = (name: string, ok: boolean, info?: unknown) => {
  console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : JSON.stringify(info));
  if (!ok) fails++;
};

const h = await call('GET', 'health');
check('health', h.status === 200 && h.data.db === true, h);
const bad = await call('POST', 'auth/signup', { email: 'nope', password: 'x' });
check('signup validation', bad.status === 400, bad);
await call('POST', 'auth/login', { email: 'x' }); // warm up
const email = `test+${Date.now()}@example.com`;
const s = await call('POST', 'auth/signup', { email: email.replace('test', 'Test'), password: 'longpassword', name: 'Test' });
check('signup', s.status === 200 && !!s.data.token, s);
const dup = await call('POST', 'auth/signup', { email, password: 'longpassword' });
check('duplicate email', dup.status === 409, dup);
const wrong = await call('POST', 'auth/login', { email, password: 'wrongpassword' });
check('wrong password', wrong.status === 401, wrong);
const l = await call('POST', 'auth/login', { email, password: 'longpassword' });
check('login', l.status === 200 && !!l.data.token, l);
const t = l.data.token;
check('no token rejected', (await call('GET', 'me')).status === 401);
check('me', (await call('GET', 'me', undefined, t)).data?.user?.email === email);
await call('PUT', 'sync/tasks', { json: '[1]', updatedAt: 100 }, t);
await call('PUT', 'sync/tasks', { json: '[old]', updatedAt: 50 }, t); // older write must not win
const list = await call('GET', 'sync', undefined, t);
check('sync last-write-wins', list.data.docs.length === 1 && list.data.docs[0].json === '[1]', list);
check('bad key rejected', (await call('PUT', 'sync/..%2f', { json: 'x' }, t)).status === 400);
const ai = await call('POST', 'ai', { prompt: 'hi' }, t);
check('ai unconfigured is a clean 503', ai.status === 503 && /not configured/i.test(ai.data.error), ai);
const tts = await call('POST', 'tts', { text: 'hi' }, t);
check('tts unconfigured is a clean 503', tts.status === 503, tts);
check('delete account', (await call('DELETE', 'me', undefined, t)).status === 200);
check('deleted token no longer works', (await call('GET', 'me', undefined, t)).status === 401);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
