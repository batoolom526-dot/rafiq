import { useEffect, useRef, useState } from 'react';
import { api, useAccount } from '../lib/api';
import { useApp } from '../lib/store';
import { useUI } from '../lib/ui';
import { pull } from '../lib/sync';

/* Talk: a 20-minute private chat with someone matched to you by interests, level and goals.
   Everything that matters (age, Sparks, matching, message safety) is decided on the server. */

type Reason = { k: 'interests' | 'subjects' | 'level' | 'near' | 'goals'; v?: string };
type Msg = { me: boolean; text: string; ts: number };
type Chat = {
  id: string; status: 'pending' | 'active' | 'ended' | 'declined' | 'expired' | 'cancelled'; iStarted: boolean; name: string;
  score: number; reasons: Reason[]; opener: string; cost: number; createdAt: number; endsAt: number | null;
  keep: { me: boolean; them: boolean }; friends: boolean; msgs: Msg[];
};
type Profile = { level: string; field: string; subjects: string; interests: string[]; goals: string[]; langs: string[]; open: boolean };
type Options = { interests: string[]; goals: string[]; levels: string[] };
type Home =
  | { step: 'age'; cost: number; minAge: number }
  | { step: 'under'; minAge: number }
  | { step: 'profile'; cost: number; name: string; options: Options }
  | { step: 'ready'; cost: number; name: string; profile: Profile; options: Options; chats: Chat[] };
type Match = { id: string; name: string; level: string; field: string; score: number; reasons: Reason[] };

const EN = {
  title: 'Talk', sub: 'A 20-minute chat with one person who studies what you study. Matched for you, not random.',
  how: ['We match you by shared interests, similar level and the same goals. You see why before you spend anything.', 'Starting a chat costs {c} Sparks. If they don’t reply within a day or say no, you get them back. Replying is free.', 'First names only. Links, phone numbers and social accounts can’t be shared. Report blocks someone right away.', 'If you both press “Keep in touch”, you become friends.'],
  signIn: 'Sign in to your Rafiq account to use Talk.', noServer: 'Talk needs the online version of Rafiq.', goSignIn: 'Sign in',
  ageQ: 'What year were you born?', ageHelp: 'Talk is for adults ({n}+). You can set this only once.', ageConfirm: 'This is my real birth year', ageGo: 'Continue',
  under: 'Talk is for people {n} and older. Everything else in Rafiq is yours to use.',
  setup: 'Your Talk profile', setupSub: 'Only your first name ({n}) and these answers are shown. Never your email.',
  level: 'Level', field: 'Major or field', fieldPh: 'e.g. Business, Nursing, Software', subjects: 'What are you studying now?', subjectsPh: 'e.g. Finance final, Anatomy',
  interests: 'Interests (pick 2–8)', goals: 'Goals (pick 1–4)', langs: 'Chat languages', save: 'Save profile', edit: 'Edit profile',
  open: 'Show me to matches', openHelp: 'Turn off to take a break. Your chats stay.',
  matches: 'Matched for you', find: 'Find matches', noMatches: 'No good matches right now. Try again later, or add more interests.',
  start: 'Start a 20-min chat · {c} ✦', why: 'Why you match', score: '{n}% match',
  chats: 'Your chats', none: 'No chats yet. Find a match below.',
  st: { pending_in: 'wants to talk', pending_out: 'Waiting for a reply', active: 'Talking now', ended: 'Ended', declined: 'Said no · Sparks back', expired: 'No reply · Sparks back', cancelled: 'Cancelled · Sparks back' },
  back: '← Talk', opener: 'Opening question', left: '{m} min left', invite: '{n} invited you to talk. Reply to start the 20 minutes. It’s free for you.',
  waiting: 'Waiting for {n} to reply. If there’s no reply within a day, your {c} Sparks come back.', firstMsg: 'You can leave one message with your invite.',
  write: 'Write a message', send: 'Send', decline: 'Not now', cancel: 'Cancel invite', end: 'End chat', endQ: 'End this chat now?',
  ended: 'This chat has ended.', keep: 'Keep in touch', kept: 'You asked to keep in touch. If {n} does too, you’ll be friends.', theyKept: '{n} wants to keep in touch!',
  friends: 'You and {n} are friends now. Find them in Friends.', report: 'Report', reportQ: 'Report and block {n}? They won’t be able to reach you again.',
  reasons: { inappropriate: 'Inappropriate', bullying: 'Bullying', spam: 'Spam', other: 'Other' }, reported: 'Reported and blocked. Thank you for keeping Talk safe.',
  spent: '−{c} Sparks. Invite sent!', back2: 'Sparks back',
  r: { interests: 'You both like {v}', subjects: 'Both studying {v}', level: 'Same level: {v}', near: 'Close level: {v}', goals: 'Same goal: {v}' },
  lv: { school: 'High school', 'uni-1': 'University · 1st year', 'uni-2': 'University · 2nd year', 'uni-3': 'University · 3rd year', 'uni-4': 'University · 4th year+', masters: 'Master’s', phd: 'PhD', work: 'Working' } as Record<string, string>,
  in: { business: 'Business', finance: 'Finance', tech: 'Tech', coding: 'Coding', design: 'Design', medicine: 'Medicine', law: 'Law', engineering: 'Engineering', science: 'Science', languages: 'Languages', writing: 'Writing', art: 'Art', music: 'Music', sports: 'Sports', gaming: 'Gaming', books: 'Books', films: 'Films', travel: 'Travel', cooking: 'Cooking', psychology: 'Psychology', startups: 'Startups', productivity: 'Productivity', adhd: 'ADHD life' } as Record<string, string>,
  go: { 'pass-exam': 'Pass an exam', 'study-buddy': 'Find a study buddy', 'stay-focused': 'Stay focused', 'practice-english': 'Practise English', 'practice-arabic': 'Practise Arabic', career: 'Career advice', 'share-tips': 'Share study tips', 'make-friends': 'Make friends' } as Record<string, string>,
  lg: { en: 'English', ar: 'Arabic' } as Record<string, string>,
};
const AR: typeof EN = {
  title: 'دردشة', sub: 'دردشة ٢٠ دقيقة مع شخص بيدرس نفس اللي بتدرسه. مختار إلك، مش عشوائي.',
  how: ['منختارلك حدا عنده نفس الاهتمامات، مستوى قريب منك ونفس الأهداف. بتشوف السبب قبل ما تصرف أي شي.', 'بدء الدردشة بكلّف {c} شرارة. إذا ما ردّ خلال يوم أو رفض، بترجعلك. الرد مجاني.', 'الاسم الأول بس. ممنوع روابط، أرقام تلفون أو حسابات سوشال. الإبلاغ بيحظر الشخص فوراً.', 'إذا انتو الاثنين كبستوا «خلّينا على تواصل»، بتصيروا أصحاب.'],
  signIn: 'سجّل دخول لحسابك برفيق لتستخدم الدردشة.', noServer: 'الدردشة بدها النسخة الأونلاين من رفيق.', goSignIn: 'تسجيل الدخول',
  ageQ: 'بأي سنة انولدت؟', ageHelp: 'الدردشة للكبار ({n}+). بتحطها مرة وحدة بس.', ageConfirm: 'هاي سنة ميلادي الحقيقية', ageGo: 'كمّل',
  under: 'الدردشة للي عمرهم {n} وفوق. باقي رفيق كله إلك.',
  setup: 'ملفك بالدردشة', setupSub: 'بيبيّن بس اسمك الأول ({n}) وهالإجابات. أبداً مش إيميلك.',
  level: 'المستوى', field: 'التخصص أو المجال', fieldPh: 'مثلاً: إدارة أعمال، تمريض، برمجة', subjects: 'شو عم تدرس هلأ؟', subjectsPh: 'مثلاً: فاينل المالية، تشريح',
  interests: 'الاهتمامات (٢–٨)', goals: 'الأهداف (١–٤)', langs: 'لغات الدردشة', save: 'احفظ', edit: 'عدّل الملف',
  open: 'خلّيني أبيّن بالترشيحات', openHelp: 'طفّيها إذا بدك استراحة. دردشاتك بتضل.',
  matches: 'مختارين إلك', find: 'لاقيلي حدا', noMatches: 'ما في ترشيحات مناسبة هلأ. جرّب بعدين أو زيد اهتمامات.',
  start: 'ابدأ دردشة ٢٠ دقيقة · {c} ✦', why: 'ليش مناسبين', score: 'تطابق {n}%',
  chats: 'دردشاتك', none: 'لسا ما في دردشات. لاقي حدا تحت.',
  st: { pending_in: 'بدّه يحكي معك', pending_out: 'بستنى الرد', active: 'عم تحكوا هلأ', ended: 'خلصت', declined: 'رفض · رجعت الشرارات', expired: 'ما ردّ · رجعت الشرارات', cancelled: 'انلغت · رجعت الشرارات' },
  back: '→ الدردشة', opener: 'سؤال البداية', left: 'باقي {m} دقيقة', invite: '{n} عزمك تحكوا. ردّ لتبلّش الـ٢٠ دقيقة. مجاني إلك.',
  waiting: 'بستنى رد {n}. إذا ما ردّ خلال يوم، بترجعلك الـ{c} شرارة.', firstMsg: 'فيك تترك رسالة وحدة مع الدعوة.',
  write: 'اكتب رسالة', send: 'إرسال', decline: 'مش هلأ', cancel: 'الغِ الدعوة', end: 'أنهِ الدردشة', endQ: 'بدك تنهي الدردشة هلأ؟',
  ended: 'الدردشة خلصت.', keep: 'خلّينا على تواصل', kept: 'طلبت تضلوا على تواصل. إذا {n} طلب كمان، بتصيروا أصحاب.', theyKept: '{n} بدّه تضلوا على تواصل!',
  friends: 'إنت و{n} صرتوا أصحاب. لاقيه بالأصحاب.', report: 'إبلاغ', reportQ: 'تبلّغ عن {n} وتحظره؟ ما رح يقدر يوصلك مرة ثانية.',
  reasons: { inappropriate: 'غير لائق', bullying: 'تنمّر', spam: 'سبام', other: 'غير' }, reported: 'تم الإبلاغ والحظر. شكراً إنك بتحافظ على الأمان.',
  spent: '−{c} شرارة. انبعتت الدعوة!', back2: 'رجعت الشرارات',
  r: { interests: 'انتو الاثنين بتحبوا {v}', subjects: 'الاثنين عم تدرسوا {v}', level: 'نفس المستوى: {v}', near: 'مستوى قريب: {v}', goals: 'نفس الهدف: {v}' },
  lv: { school: 'مدرسة', 'uni-1': 'جامعة · سنة أولى', 'uni-2': 'جامعة · سنة ثانية', 'uni-3': 'جامعة · سنة ثالثة', 'uni-4': 'جامعة · رابعة وفوق', masters: 'ماجستير', phd: 'دكتوراه', work: 'موظف' },
  in: { business: 'إدارة أعمال', finance: 'مالية', tech: 'تكنولوجيا', coding: 'برمجة', design: 'تصميم', medicine: 'طب', law: 'قانون', engineering: 'هندسة', science: 'علوم', languages: 'لغات', writing: 'كتابة', art: 'فن', music: 'موسيقى', sports: 'رياضة', gaming: 'ألعاب', books: 'كتب', films: 'أفلام', travel: 'سفر', cooking: 'طبخ', psychology: 'علم نفس', startups: 'شركات ناشئة', productivity: 'إنتاجية', adhd: 'حياة مع ADHD' },
  go: { 'pass-exam': 'أنجح بامتحان', 'study-buddy': 'ألاقي رفيق دراسة', 'stay-focused': 'أضل مركّز', 'practice-english': 'أتمرن إنجليزي', 'practice-arabic': 'أتمرن عربي', career: 'نصايح شغل', 'share-tips': 'نتبادل نصايح دراسة', 'make-friends': 'أتعرف على ناس' },
  lg: { en: 'إنجليزي', ar: 'عربي' },
};
const AR_ERR: [RegExp, string][] = [
  [/Phone numbers/, 'ممنوع تشارك أرقام تلفون بالدردشة.'],
  [/Links and emails/, 'ممنوع روابط أو إيميلات بالدردشة. خلّيها أسماء أولى ودراسة.'],
  [/Social accounts/, 'ممنوع حسابات سوشال بالدردشة. اكبس «خلّينا على تواصل» بدالها.'],
  [/keep it kind/, 'ما فينا نبعت هالرسالة. خلّينا لطيفين.'],
  [/under 500/, 'خلّي الرسالة أقل من ٥٠٠ حرف.'],
  [/need (\d+) Sparks/, 'بدك $1 شرارة. ما معك كفاية هلأ.'],
  [/Slow down/, 'شوي شوي 🙂'],
  [/has ended/, 'الدردشة خلصت.'],
  [/Wait for them to reply/, 'استنى ليردّ.'],
  [/already have a chat/, 'عندك دردشة مع هالشخص.'],
  [/other invites/, 'استنى ردود دعواتك الثانية أول.'],
  [/Daily limit/, 'وصلت للحد اليومي. بيرجع بكرا.'],
  [/isn’t available/, 'هالشخص مش متاح هلأ.'],
  [/at least 2 interests/, 'اختار اهتمامين على الأقل.'],
  [/at least one goal/, 'اختار هدف واحد على الأقل.'],
  [/change what you wrote/, 'غيّر اللي كتبته بملفك لو سمحت.'],
  [/year you were born/, 'اكتب سنة ميلادك.'],
];
const errText = (e: unknown, lang: string) => {
  const m = (e as Error)?.message || '';
  if (lang !== 'ar') return m;
  for (const [re, ar] of AR_ERR) { const hit = m.match(re); if (hit) return ar.replace('$1', hit[1] || ''); }
  return m;
};
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

export function Talk() {
  const lang = useApp((s) => s.data.profile.lang);
  const L = lang === 'ar' ? AR : EN;
  const { user, health } = useAccount();
  const { setTab, toast } = useUI();
  const [home, setHome] = useState<Home | null>(null);
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = async () => {
    try { setHome(await api<Home>('talk')); setErr(''); } catch (e) { setErr(errText(e, document.documentElement.lang)); }
  };
  useEffect(() => {
    if (!user) return;
    load();
    const id = window.setInterval(() => { if (document.visibilityState === 'visible' && !openId) load(); }, 20_000);
    return () => window.clearInterval(id);
  }, [user?.id, openId]);

  if (!health || !user)
    return (
      <div className="stack lg">
        <h1>{L.title}</h1>
        <div className="card soft stack"><p>{health ? L.signIn : L.noServer}</p>
          {health && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setTab('me')}>{L.goSignIn}</button>}</div>
      </div>
    );
  if (openId) return <ChatView id={openId} L={L} onBack={() => { setOpenId(null); load(); }} />;
  if (!home) return <div className="stack lg"><h1>{L.title}</h1>{err ? <p className="feedback n">{err}</p> : <p className="muted">…</p>}</div>;

  return (
    <div className="stack lg talk">
      <header className="stack">
        <h1>{L.title}</h1>
        <p className="lede">{L.sub}</p>
      </header>
      {home.step === 'age' && <AgeStep L={L} onDone={setHome} />}
      {home.step === 'under' && <div className="card soft"><p>{fill(L.under, { n: home.minAge })}</p></div>}
      {(home.step === 'profile' || (home.step === 'ready' && editing)) && (
        <ProfileForm L={L} home={home} onDone={(h) => { setHome(h); setEditing(false); toast('✓'); }} />
      )}
      {home.step === 'ready' && !editing && (
        <>
          <Chats L={L} chats={home.chats} onOpen={setOpenId} />
          <Matches L={L} cost={home.cost} onStarted={(c) => { pull().catch(() => {}); toast(fill(L.spent, { c: home.cost })); setOpenId(c.id); }} />
          <section className="stack">
            <label className="toggle"><span><b>{L.open}</b><br /><span className="tiny muted">{L.openHelp}</span></span>
              <input type="checkbox" className="switch" checked={home.profile.open} onChange={async (e) => setHome(await api<Home>('talk/open', { method: 'POST', body: JSON.stringify({ open: e.target.checked }) }))} /></label>
            <button className="btn ghost sm" style={{ justifySelf: 'start' }} onClick={() => setEditing(true)}>{L.edit}</button>
          </section>
        </>
      )}
      {home.step !== 'ready' && home.step !== 'under' && (
        <ul className="talk-how">{L.how.map((h, i) => <li key={i}>{fill(h, { c: 'cost' in home ? home.cost : 40 })}</li>)}</ul>
      )}
    </div>
  );
}

function AgeStep({ L, onDone }: { L: typeof EN; onDone: (h: Home) => void }) {
  const [year, setYear] = useState('');
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState('');
  return (
    <form className="card soft stack" onSubmit={async (e) => {
      e.preventDefault(); setErr('');
      try { onDone(await api<Home>('talk/age', { method: 'POST', body: JSON.stringify({ birthYear: Number(year), confirm: ok }) })); } catch (e2) { setErr(errText(e2, document.documentElement.lang)); }
    }}>
      <h2>{L.ageQ}</h2>
      <p className="small muted">{fill(L.ageHelp, { n: 18 })}</p>
      <input id="talk-year" className="input num" inputMode="numeric" maxLength={4} placeholder="2004" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} style={{ maxWidth: 160 }} />
      <label className="row small"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> {L.ageConfirm}</label>
      {err && <p className="feedback n">{err}</p>}
      <button className="btn" style={{ justifySelf: 'start' }} disabled={year.length !== 4 || !ok}>{L.ageGo}</button>
    </form>
  );
}

function Pick({ all, value, labels, max, onChange }: { all: string[]; value: string[]; labels: Record<string, string>; max: number; onChange: (v: string[]) => void }) {
  return (
    <div className="chips">
      {all.map((x) => {
        const on = value.includes(x);
        return <button type="button" key={x} className="chip" aria-pressed={on} disabled={!on && value.length >= max} onClick={() => onChange(on ? value.filter((y) => y !== x) : [...value, x])}>{labels[x] || x}</button>;
      })}
    </div>
  );
}

function ProfileForm({ L, home, onDone }: { L: typeof EN; home: Extract<Home, { step: 'profile' | 'ready' }>; onDone: (h: Home) => void }) {
  const lang = useApp((s) => s.data.profile.lang);
  const p0 = home.step === 'ready' ? home.profile : null;
  const [p, setP] = useState<Profile>(p0 || { level: 'uni-1', field: '', subjects: '', interests: [], goals: [], langs: [lang === 'ar' ? 'ar' : 'en'], open: true });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Profile, v: any) => setP((x) => ({ ...x, [k]: v }));
  return (
    <form className="card soft stack talk-form" onSubmit={async (e) => {
      e.preventDefault(); setErr(''); setBusy(true);
      try { onDone(await api<Home>('talk/profile', { method: 'POST', body: JSON.stringify(p) })); } catch (e2) { setErr(errText(e2, document.documentElement.lang)); } finally { setBusy(false); }
    }}>
      <h2>{L.setup}</h2>
      <p className="small muted">{fill(L.setupSub, { n: home.name })}</p>
      <label className="field"><span>{L.level}</span>
        <select className="select" value={p.level} onChange={(e) => set('level', e.target.value)}>{home.options.levels.map((l) => <option key={l} value={l}>{L.lv[l] || l}</option>)}</select></label>
      <label className="field"><span>{L.field}</span><input className="input" maxLength={40} placeholder={L.fieldPh} value={p.field} onChange={(e) => set('field', e.target.value)} /></label>
      <label className="field"><span>{L.subjects}</span><input className="input" maxLength={120} placeholder={L.subjectsPh} value={p.subjects} onChange={(e) => set('subjects', e.target.value)} /></label>
      <div className="field"><span>{L.interests}</span><Pick all={home.options.interests} value={p.interests} labels={L.in} max={8} onChange={(v) => set('interests', v)} /></div>
      <div className="field"><span>{L.goals}</span><Pick all={home.options.goals} value={p.goals} labels={L.go} max={4} onChange={(v) => set('goals', v)} /></div>
      <div className="field"><span>{L.langs}</span><Pick all={['en', 'ar']} value={p.langs} labels={L.lg} max={2} onChange={(v) => v.length && set('langs', v)} /></div>
      {err && <p className="feedback n">{err}</p>}
      <button className="btn" style={{ justifySelf: 'start' }} disabled={busy || p.interests.length < 2 || !p.goals.length}>{L.save}</button>
    </form>
  );
}

function reasonText(L: typeof EN, r: Reason, lang: string) {
  const v = r.v || '';
  const val = r.k === 'interests' ? v.split(',').map((x) => L.in[x] || x).join(', ')
    : r.k === 'goals' ? v.split(',').map((x) => L.go[x] || x).join(', ')
    : r.k === 'level' || r.k === 'near' ? (L.lv[v] || v) : `“${v}”`;
  return fill(L.r[r.k], { v: val });
}

function Matches({ L, cost, onStarted }: { L: typeof EN; cost: number; onStarted: (c: Chat) => void }) {
  const lang = useApp((s) => s.data.profile.lang);
  const sparks = useApp((s) => s.data.rewards.sparks);
  const [list, setList] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const find = async () => { setErr(''); setBusy('find'); try { setList((await api<{ matches: Match[] }>('talk/matches')).matches); } catch (e) { setErr(errText(e, document.documentElement.lang)); } finally { setBusy(null); } };
  return (
    <section className="stack">
      <div className="section-title"><h2>{L.matches}</h2><button className="btn sm" id="talk-find" onClick={find} disabled={busy === 'find'}>{L.find}</button></div>
      {err && <p className="feedback n">{err}</p>}
      {list && !list.length && <p className="muted">{L.noMatches}</p>}
      {list?.map((m) => (
        <article key={m.id} className="match-card">
          <div className="who"><span className="av">{m.name.slice(0, 1)}</span>
            <div className="grow"><b>{m.name}</b><span className="tiny muted">{[L.lv[m.level] || m.level, m.field].filter(Boolean).join(' · ')}</span></div>
            <span className="score num">{fill(L.score, { n: m.score })}</span></div>
          <p className="tiny eyebrow">{L.why}</p>
          <ul>{m.reasons.map((r, i) => <li key={i}>{reasonText(L, r, lang)}</li>)}</ul>
          <button className="btn block" disabled={!!busy || sparks < cost} onClick={async () => {
            setBusy(m.id); setErr('');
            try { const r = await api<{ chat: Chat }>('talk/start', { method: 'POST', body: JSON.stringify({ id: m.id }) }); onStarted(r.chat); } catch (e) { setErr(errText(e, document.documentElement.lang)); } finally { setBusy(null); }
          }}>{fill(L.start, { c: cost })}</button>
        </article>
      ))}
    </section>
  );
}

function statusLabel(L: typeof EN, c: Chat) {
  if (c.status === 'pending') return c.iStarted ? L.st.pending_out : L.st.pending_in;
  return L.st[c.status];
}

function Chats({ L, chats, onOpen }: { L: typeof EN; chats: Chat[]; onOpen: (id: string) => void }) {
  return (
    <section className="stack">
      <h2>{L.chats}</h2>
      {!chats.length && <p className="muted small">{L.none}</p>}
      {chats.map((c) => (
        <button key={c.id} className={'subject-row talk-row' + (c.status === 'pending' && !c.iStarted ? ' hot' : '')} onClick={() => onOpen(c.id)}>
          <span className="subject-ic">{c.name.slice(0, 1)}</span>
          <span className="subject-main"><b>{c.name}</b><span className="tiny muted">{statusLabel(L, c)}{c.msgs.length ? ' · ' + c.msgs[c.msgs.length - 1].text.slice(0, 40) : ''}</span></span>
          <span className="subject-side num">{c.score}%</span>
        </button>
      ))}
    </section>
  );
}

function ChatView({ id, L, onBack }: { id: string; L: typeof EN; onBack: () => void }) {
  const { toast } = useUI();
  const [c, setC] = useState<Chat | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());
  const [reporting, setReporting] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const load = async () => { try { setC((await api<{ chat: Chat }>(`talk/chat/${id}`)).chat); } catch (e) { setErr(errText(e, document.documentElement.lang)); } };
  useEffect(() => {
    load();
    const a = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 3000);
    const b = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(a); window.clearInterval(b); };
  }, [id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [c?.msgs.length]);
  if (!c) return <div className="stack"><button className="btn ghost sm" onClick={onBack}>{L.back}</button>{err && <p className="feedback n">{err}</p>}</div>;

  const act = async (path: string, body: unknown = {}) => {
    setErr('');
    try { const r = await api<any>(`talk/chat/${id}/${path}`, { method: 'POST', body: JSON.stringify(body) }); if (r.chat) setC(r.chat); return r; } catch (e) { setErr(errText(e, document.documentElement.lang)); return null; }
  };
  const live = c.status === 'active' && (c.endsAt || 0) > now;
  const canWrite = live || (c.status === 'pending' && (!c.iStarted || c.msgs.length === 0));
  const mins = c.endsAt ? Math.max(0, Math.ceil((c.endsAt - now) / 60000)) : 20;
  const over = c.status === 'ended' || (c.status === 'active' && !live);
  const talked = c.msgs.some((m) => !m.me) && c.msgs.some((m) => m.me);

  return (
    <div className="stack talk-chat">
      <div className="row between">
        <button className="btn ghost sm" onClick={onBack}>{L.back}</button>
        {live && <span className="ready-chip num">{fill(L.left, { m: mins })}</span>}
      </div>
      <header className="who"><span className="av">{c.name.slice(0, 1)}</span><div className="grow"><h2>{c.name}</h2><span className="tiny muted">{statusLabel(L, c)} · {c.score}%</span></div></header>
      <div className="opener"><p className="eyebrow">{L.opener}</p><p dir="auto">{c.opener}</p></div>
      {c.status === 'pending' && !c.iStarted && <p className="note-line">{fill(L.invite, { n: c.name })}</p>}
      {c.status === 'pending' && c.iStarted && <p className="note-line">{fill(L.waiting, { n: c.name, c: c.cost })}{c.msgs.length === 0 ? ' ' + L.firstMsg : ''}</p>}
      <div className="msgs" aria-live="polite">
        {c.msgs.map((m, i) => <p key={i} dir="auto" className={'msg' + (m.me ? ' me' : '')}>{m.text}</p>)}
        <div ref={end} />
      </div>
      {err && <p className="feedback n">{err}</p>}
      {canWrite && (
        <form className="ask-bar" onSubmit={async (e) => { e.preventDefault(); const tx = text.trim(); if (!tx) return; const r = await act('send', { text: tx }); if (r) setText(''); }}>
          <input className="input" dir="auto" id="talk-input" maxLength={500} placeholder={L.write} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={!text.trim()}>{L.send}</button>
        </form>
      )}
      <div className="row">
        {c.status === 'pending' && !c.iStarted && <button className="btn ghost sm" onClick={async () => { if (await act('decline')) onBack(); }}>{L.decline}</button>}
        {c.status === 'pending' && c.iStarted && <button className="btn ghost sm" onClick={async () => { const r = await act('cancel'); if (r) { pull().catch(() => {}); toast(L.back2); onBack(); } }}>{L.cancel}</button>}
        {live && <button className="btn ghost sm" onClick={() => { if (confirm(L.endQ)) act('end'); }}>{L.end}</button>}
        {(over || live) && talked && !c.friends && !c.keep.me && <button className="btn sm" id="talk-keep" onClick={() => act('keep')}>{L.keep}</button>}
        <button className="btn link danger-link" onClick={() => setReporting((x) => !x)}>{L.report}</button>
      </div>
      {over && <p className="small muted">{L.ended}</p>}
      {c.friends ? <p className="feedback y">{fill(L.friends, { n: c.name })}</p>
        : c.keep.me ? <p className="small">{fill(L.kept, { n: c.name })}</p>
        : c.keep.them ? <p className="small"><b>{fill(L.theyKept, { n: c.name })}</b></p> : null}
      {reporting && (
        <div className="card soft stack">
          <p>{fill(L.reportQ, { n: c.name })}</p>
          <div className="chips">{(Object.keys(L.reasons) as (keyof typeof L.reasons)[]).map((k) => (
            <button key={k} className="chip" onClick={async () => {
              try { await api('friends/report', { method: 'POST', body: JSON.stringify({ id: (c as any).otherId, chatId: id, reason: k }) }); toast(L.reported); onBack(); } catch (e) { setErr(errText(e, document.documentElement.lang)); }
            }}>{L.reasons[k]}</button>
          ))}</div>
        </div>
      )}
    </div>
  );
}
