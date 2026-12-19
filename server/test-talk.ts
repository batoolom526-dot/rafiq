// Talk + Sparks guard test: MONGODB_URI=... npx tsx server/test-talk.ts
// Uses its own "rafiq_talk_test" database (dropped at the start). AI keys are not needed.
if (!process.env.MONGODB_URI) { console.log('Set MONGODB_URI to run the Talk tests.'); process.exit(0); }
process.env.MONGODB_DB = 'rafiq_talk_test';
process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret-123';
const { handle } = await import('./router.js');
const { db } = await import('./db.js');
const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const r = await handle(new Request('http://x/api/' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }));
  return { status: r.status, data: await r.json().catch(() => null) as any };
};
let fails = 0;
const check = (name: string, ok: boolean, info?: unknown) => { console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : JSON.stringify(info)); if (!ok) fails++; };
const d = await db(); await d.dropDatabase();
const mk = async (name: string) => { const r = await call('POST', 'auth/signup', { email: `u${Math.random().toString(36).slice(2)}@ex.com`, password: 'password123', name }); if (!r.data?.token) console.log('signup', JSON.stringify(r)); return r.data.token as string; };
const A = await mk('Lina Haddad'), B = await mk('Omar K'), C = await mk('Teen'), D = await mk('Dana');
const sparks = async (t: string) => { const r = await call('GET', 'sync', undefined, t); const doc = r.data.docs.find((x: any) => x.key === 'rewards'); return doc ? JSON.parse(doc.json).sparks : 0; };
const setSparks = (t: string, n: number, at = Date.now()) => call('PUT', 'sync/rewards', { json: JSON.stringify({ sparks: n, ledger: [] }), updatedAt: at }, t);

// --- Sparks guard
await setSparks(A, 100);
check('first upload kept (<=1000)', (await sparks(A)) === 100);
await setSparks(A, 150, Date.now() + 1);
check('+50 same day kept', (await sparks(A)) === 150);
await setSparks(A, 5000, Date.now() + 2);
check('+4850 trimmed to daily allowance (+50 left)', (await sparks(A)) === 200, await sparks(A));
await setSparks(A, 120, Date.now() + 3);
check('spending (decrease) always kept', (await sparks(A)) === 120);
await setSparks(B, 60); await setSparks(D, 60);

// --- age gate
let r = await call('GET', 'talk', undefined, A);
check('asks age first', r.data.step === 'age', r.data);
r = await call('POST', 'talk/age', { birthYear: 2000 }, A);
check('needs confirm', r.status === 400);
r = await call('POST', 'talk/age', { birthYear: 2000, confirm: true }, A);
check('adult -> profile step', r.data.step === 'profile' && r.data.name === 'Lina', r.data);
r = await call('POST', 'talk/age', { birthYear: 2012, confirm: true }, A);
check('birth year cannot be changed later', r.data.step === 'profile', r.data);
r = await call('POST', 'talk/age', { birthYear: 2011, confirm: true }, C);
check('under 18 blocked', r.data.step === 'under', r.data);
r = await call('POST', 'talk/profile', { level: 'uni-3', interests: ['finance', 'business'], goals: ['pass-exam'] }, C);
check('under 18 cannot make a profile', r.status === 403, r);
await call('POST', 'talk/age', { birthYear: 1999, confirm: true }, B);
await call('POST', 'talk/age', { birthYear: 2001, confirm: true }, D);

// --- profiles
r = await call('POST', 'talk/profile', { level: 'uni-3', field: 'Business', subjects: 'Finance, accounting', interests: ['finance'], goals: ['pass-exam'] }, A);
check('needs 2 interests', r.status === 400);
r = await call('POST', 'talk/profile', { level: 'uni-3', field: 'Business', subjects: 'call me 0791234567', interests: ['finance', 'business'], goals: ['pass-exam'] }, A);
check('phone in profile blocked', r.status === 400, r.data);
r = await call('POST', 'talk/profile', { level: 'uni-3', field: 'Business', subjects: 'Finance final, accounting', interests: ['finance', 'business', 'productivity'], goals: ['pass-exam', 'study-buddy'], langs: ['en', 'ar'] }, A);
check('profile saved', r.data.step === 'ready', r.data);
await call('POST', 'talk/profile', { level: 'uni-3', field: 'Finance', subjects: 'Corporate finance final', interests: ['finance', 'business', 'tech'], goals: ['pass-exam'], langs: ['ar'] }, B);
await call('POST', 'talk/profile', { level: 'work', field: 'Art', subjects: 'Painting', interests: ['art', 'music'], goals: ['make-friends'], langs: ['en'] }, D);

// --- matching
r = await call('GET', 'talk/matches', undefined, A);
const m = r.data.matches;
check('Omar matched with score and reasons, Dana (no overlap) not shown', m.length === 1 && m[0].name === 'Omar' && m[0].score >= 60 && m[0].reasons.length >= 3, m);
check('teen never appears', !m.some((x: any) => x.name === 'Teen'));
const bId = m[0].id;

// --- start: cost, refund on decline
r = await call('POST', 'talk/start', { id: bId }, A);
check('start costs 40', r.status === 200 && r.data.sparks === 80 && r.data.chat.status === 'pending' && r.data.chat.opener, r.data);
const chat1 = r.data.chat.id;
check('chat in Arabic (only shared language)', /[\u0600-\u06FF]/.test(r.data.chat.opener), r.data.chat.opener);
r = await call('POST', 'talk/start', { id: bId }, A);
check('no second chat with same person', r.status === 409);
r = await call('POST', `talk/chat/${chat1}/send`, { text: 'Hi! Finance final too?' }, A);
check('starter can leave one message', r.status === 200 && r.data.chat.msgs.length === 1, r.data);
r = await call('POST', `talk/chat/${chat1}/send`, { text: 'hello??' }, A);
check('but not two before a reply', r.status === 409);
r = await call('POST', `talk/chat/${chat1}/decline`, {}, B);
check('decline ok', r.status === 200);
check('declined -> 40 refunded', (await sparks(A)) === 120, await sparks(A));

// --- start again (after decline, a new chat is allowed), reply starts the timer
r = await call('POST', 'talk/start', { id: bId }, A);
const chat2 = r.data.chat.id;
r = await call('GET', 'talk', undefined, B);
check('Omar sees the invite with Lina first name', r.data.chats.some((c: any) => c.id === chat2 && c.status === 'pending' && c.name === 'Lina' && !c.iStarted), r.data.chats);
for (const [t, bad] of [['my number is 079 123 4567', 'phone'], ['add me on insta', 'social'], ['see www.site.com', 'link'], ['mail me a@b.co', 'email'], ['٠٧٩١٢٣٤٥٦٧', 'arabic digits phone']]) {
  r = await call('POST', `talk/chat/${chat2}/send`, { text: t }, B);
  check(`blocked: ${bad}`, r.status === 400, r.data);
}
r = await call('POST', `talk/chat/${chat2}/send`, { text: 'أهلين! أنا كمان عندي فاينل' }, B);
check('reply starts the 20 minutes', r.data.chat.status === 'active' && r.data.chat.endsAt - Date.now() > 19 * 60_000, r.data.chat);
r = await call('POST', `talk/chat/${chat2}/send`, { text: 'Great, what topic is hardest?' }, A);
check('chat flows', r.data.chat.msgs.length === 2 && r.data.chat.msgs[1].me, r.data.chat.msgs);
check('reply was free for Omar', (await sparks(B)) === 60);

// --- keep in touch -> friends
r = await call('POST', `talk/chat/${chat2}/keep`, {}, A);
check('one side keep: not friends yet', r.data.chat.keep.me && !r.data.chat.friends);
r = await call('POST', `talk/chat/${chat2}/keep`, {}, B);
check('both keep -> friends', r.data.chat.friends, r.data.chat);
r = await call('GET', 'friends', undefined, A);
check('Omar in friends list', r.data.friends.some((f: any) => f.name === 'Omar K' || f.name === 'Omar'), r.data.friends);
r = await call('GET', 'talk/matches', undefined, A);
check('friends no longer shown as matches', !r.data.matches.some((x: any) => x.id === bId));

// --- expiry refund: invite D? D does not match A (no overlap) -> start must still check availability
r = await call('POST', 'talk/start', { id: (await call('GET','me',undefined,D)).data.id || 'x' }, A);
// Force: make a pending chat old and check refund
const me = (await call('GET', 'me', undefined, A)).data;
const before = await sparks(A);
await d.collection('talkChats').insertOne({ a: 'z', b: me.id ?? me.user?.id, from: me.id ?? me.user?.id, to: 'z', status: 'pending', cost: 40, createdAt: new Date(Date.now() - 25 * 3600_000), msgs: [], keep: {} });
await call('GET', 'talk', undefined, A);
check('unanswered after 24h -> refunded', (await sparks(A)) === before + 40, { before, after: await sparks(A), me });

// --- report blocks and ends
r = await call('POST', 'talk/start', { id: bId }, A); // they're friends now: allowed? (should be fine either way)
const third = r.data.chat?.id;
const aIdNow = (await call('GET', 'me', undefined, A)).data; r = await call('POST', 'friends/report', { id: aIdNow.id ?? aIdNow.user?.id, reason: 'inappropriate' }, B);
check('report from chat ok', r.status === 200, r.data);
const rep = await d.collection('reports').findOne({});
check('report saved with chat messages', (rep?.recentMessages || []).some((x: any) => x.talk), rep);
r = await call('GET', 'talk/matches', undefined, B);
check('blocked person never matched again', !r.data.matches.some((x: any) => x.name === 'Lina'));
if (third) { r = await call('GET', `talk/chat/${third}`, undefined, A); check('open chat ended by report', r.data.chat.status === 'ended', r.data.chat); }

// --- not enough sparks
await setSparks(D, 10, Date.now() + 10);
await call('POST', 'talk/profile', { level: 'uni-3', field: 'Finance', subjects: 'finance', interests: ['finance', 'business'], goals: ['pass-exam'], langs: ['en'] }, D);
const mA = (await call('GET', 'me', undefined, A)).data;
r = await call('POST', 'talk/start', { id: mA.id ?? mA.user?.id }, D);
check('not enough Sparks -> 402 clear message', r.status === 402 && /40 Sparks/.test(r.data.error), r.data);

// --- delete account removes Talk data
await call('DELETE', 'me', undefined, A);
check('account delete removes Talk profile', !(await d.collection('talkProfiles').findOne({ userId: mA.id ?? mA.user?.id })));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
