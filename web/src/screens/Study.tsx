import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { useT, useUI, withThinking } from '../lib/ui';
import { ask, askJSON, aiErrorKey, aiReady, langLine } from '../lib/ai';
import { earn, newCard, newTask, reviewCard } from '../lib/engine';
import { readFileText, FileReadError, MAX_FILE_MB, STUDY_TYPES } from '../lib/files';
import { addDays, dayKey, uid } from '../lib/util';
import type { Notebook } from '../lib/types';
import { Field, MicButton, SpeakButton } from '../components/ui';
import { IBook, IChevron, IEdit, IPlus, ITrash, IUpload, IWand } from '../components/Icons';
import { BuildGuide, GuideView, QuestView } from './Guide';
import { nextIn, readiness } from '../lib/guide';

const MAX_CTX = 60000;

const sourcesText = (nb: Notebook) =>
  nb.sources.map((s, i) => `[S${i + 1}] ${s.name}\n${s.text}`).join('\n\n').slice(0, MAX_CTX);

export function Study() {
  const t = useT();
  const notebooks = useApp((s) => s.data.notebooks);
  const setTab = useUI((s) => s.setTab);
  const [openId, setOpenId] = useState<string | null>(() => sessionStorage.getItem('rafiq-open-subject'));
  useEffect(() => { sessionStorage.removeItem('rafiq-open-subject'); }, []);
  const nb = notebooks.find((n) => n.id === openId);

  if (nb) return <NotebookView nb={nb} onBack={() => setOpenId(null)} />;

  const today = dayKey();
  return (
    <div className="stack xl">
      <div className="row between">
        <h1>{t('sub.title')}</h1>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm soft" id="to-games" onClick={() => setTab('games')}>🎮 {t('games.title')}</button>
          <button className="btn sm soft" onClick={() => setTab('notes')}><IEdit /> {t('study.toNotes')}</button>
        </div>
      </div>
      {notebooks.length > 0 && (
        <div className="subjects">
          {notebooks.map((n) => {
            const nx = nextIn(n, today);
            const ready = readiness(n.studyGuide, n.guideProgress);
            return (
              <button key={n.id} className="subject-row" onClick={() => setOpenId(n.id)}>
                <span className="subject-ic" aria-hidden="true"><IBook /></span>
                <span className="subject-main">
                  <b dir="auto">{n.title}</b>
                  <span className="small muted" dir="auto">{nextLabel(t, nx)}</span>
                  {n.studyGuide && <span className="mini-meter"><i style={{ width: ready + '%' }} /></span>}
                </span>
                <span className="subject-side num">{n.studyGuide ? ready + '%' : ''}<IChevron className="flip-rtl" /></span>
              </button>
            );
          })}
        </div>
      )}
      <NewSubject onMade={setOpenId} first={!notebooks.length} />
    </div>
  );
}

/** label for a subject's next step (used on Subjects and Today) */
export function nextLabel(t: (k: string, v?: Record<string, string | number>) => string, nx: ReturnType<typeof nextIn>) {
  switch (nx.kind) {
    case 'materials': return t('next.materials');
    case 'build': return t('next.build');
    case 'section': return t('next.section', { n: nx.i + 1, s: nx.title });
    case 'level': return t('next.level', { s: nx.title });
    case 'cards': return nx.n ? t('next.cards', { n: nx.n }) : t('next.addCards');
    case 'quiz': return t('next.quiz');
    default: return t('next.done');
  }
}

/** "What are you studying?": a name, then straight into adding material. */
export function NewSubject({ onMade, first }: { onMade: (id: string) => void; first?: boolean }) {
  const t = useT();
  const mutate = useApp((s) => s.mutate);
  const spaces = useApp((s) => s.data.profile.spaces);
  const [name, setName] = useState('');
  const create = () => {
    if (!name.trim()) return;
    const id = uid();
    mutate((d) => {
      d.notebooks.push({ id, title: name.trim(), space: spaces.includes('study') ? 'study' : spaces[0], sources: [], cards: [], chat: [], quizzes: [], weakTopics: [], createdAt: Date.now(), updatedAt: Date.now() });
    });
    setName('');
    sessionStorage.setItem('rafiq-sub-tab', 'materials');
    onMade(id);
  };
  return (
    <div className={'new-subject' + (first ? ' first' : '')}>
      {first && <p className="eyebrow">{t('sub.step1')}</p>}
      <h2>{t(first ? 'sub.whatStudying' : 'sub.addAnother')}</h2>
      {first && <p className="muted">{t('sub.howItWorks')}</p>}
      <div className="row nowrap">
        <input id="nb-name" className="input grow" placeholder={t('sub.namePh')} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
        <button className="btn" onClick={create} disabled={!name.trim()}><IPlus /> {t('sub.create')}</button>
      </div>
    </div>
  );
}

type SubTab = 'guide' | 'quest' | 'practice' | 'materials' | 'ask';

function NotebookView({ nb, onBack }: { nb: Notebook; onBack: () => void }) {
  const t = useT();
  const mutate = useApp((s) => s.mutate);
  const setUiTab = useUI((s) => s.setTab);
  const [tab, setTab] = useState<SubTab>(() => {
    const want = sessionStorage.getItem('rafiq-sub-tab') as SubTab | null;
    if (want && (want !== 'quest' || nb.studyGuide)) return want;
    return nb.sources.length || nb.studyGuide ? 'guide' : 'materials';
  });
  useEffect(() => { sessionStorage.removeItem('rafiq-sub-tab'); }, []);
  const [confirmDel, setConfirmDel] = useState(false);
  const upd = (fn: (n: Notebook) => void) =>
    mutate((d) => {
      const x = d.notebooks.find((y) => y.id === nb.id);
      if (x) {
        fn(x);
        x.updatedAt = Date.now();
      }
    });
  const tabs: SubTab[] = nb.studyGuide ? ['guide', 'quest', 'practice', 'materials', 'ask'] : ['guide', 'practice', 'materials', 'ask'];
  const ready = readiness(nb.studyGuide, nb.guideProgress);

  return (
    <div className="stack xl subject">
      <div className="row between nowrap">
        <button className="btn sm ghost" onClick={onBack}>{t('sub.all')}</button>
        {confirmDel ? (
          <div className="row">
            <button className="btn sm danger" onClick={() => { mutate((d) => { d.notebooks = d.notebooks.filter((x) => x.id !== nb.id); }); onBack(); }}>{t('delete')}</button>
            <button className="btn sm ghost" onClick={() => setConfirmDel(false)}>{t('cancel')}</button>
          </div>
        ) : (
          <button className="icon-btn" aria-label={t('delete')} onClick={() => setConfirmDel(true)}><ITrash /></button>
        )}
      </div>
      <div className="subject-head">
        <h1 dir="auto">{nb.title}</h1>
        {nb.studyGuide && <span className="ready-chip num">{t('sub.ready', { n: ready })}</span>}
      </div>
      <div className="tabs" role="tablist">
        {tabs.map((x) => <button key={x} role="tab" className="chip" aria-pressed={tab === x} aria-selected={tab === x} onClick={() => setTab(x)}>{t('sub.' + x)}</button>)}
      </div>
      {tab === 'guide' && (nb.studyGuide ? <GuideView nb={nb} upd={upd} onQuest={() => setTab('quest')} /> : nb.sources.length ? <BuildGuide nb={nb} upd={upd} /> : <StartMaterials onGo={() => setTab('materials')} />)}
      {tab === 'quest' && nb.studyGuide && <QuestView nb={nb} upd={upd} />}
      {tab === 'practice' && (
        <div className="stack xl">
          <section className="stack"><h2>{t('study.cards')}</h2><Cards nb={nb} upd={upd} /></section>
          {nb.sources.length > 0 && <section className="stack"><h2>{t('sub.quickQuiz')}</h2><Quiz nb={nb} upd={upd} /></section>}
          <section className="stack">
            <h2>{t('games.title')}</h2>
            <p className="muted">{t('sub.gamesWhy')}</p>
            <button className="btn soft" style={{ justifySelf: 'start' }} onClick={() => { try { localStorage.setItem('rafiq-game-src', 'nb:' + nb.id); } catch {} setUiTab('games'); }}>🎮 {t('sub.playGames')}</button>
          </section>
        </div>
      )}
      {tab === 'materials' && (
        <div className="stack xl">
          <Sources nb={nb} upd={upd} />
          {nb.sources.length > 0 && !nb.studyGuide && <BuildGuide nb={nb} upd={upd} compact onStart={() => setTab('guide')} />}
          {(nb.summary || nb.guide) && (
            <details className="card soft">
              <summary>{t('sub.oldNotes')}</summary>
              <div className="prose out">{[nb.summary, nb.guide].filter(Boolean).join('\n\n')}</div>
            </details>
          )}
        </div>
      )}
      {tab === 'ask' && (nb.sources.length > 0 ? (
        <div className="stack xl">
          <Ask nb={nb} upd={upd} />
          <section className="stack"><h2>{t('study.explain')}</h2><Explain nb={nb} /></section>
        </div>
      ) : <p className="card soft">{t('study.noSources')}</p>)}
    </div>
  );
}

function StartMaterials({ onGo }: { onGo: () => void }) {
  const t = useT();
  return (
    <div className="build-guide stack lg">
      <p className="eyebrow">{t('sub.step1')}</p>
      <h2>{t('sub.addFirst')}</h2>
      <p className="muted">{t('sub.addFirstWhy')}</p>
      <button className="btn big" onClick={onGo}>{t('sub.addMaterials')}</button>
    </div>
  );
}

type Upd = (fn: (n: Notebook) => void) => void;

function Sources({ nb, upd }: { nb: Notebook; upd: Upd }) {
  const t = useT();
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const add = (n: string, body: string) => {
    if (!body.trim()) return;
    upd((x) => {
      x.sources.push({ id: uid(), name: n.trim() || `Source ${x.sources.length + 1}`, text: body.trim().slice(0, 400000), addedAt: Date.now() });
    });
  };
  const [drag, setDrag] = useState(false);
  const onFiles = async (files: File[]) => {
    if (!files.length) return;
    setErr('');
    setBusy(true);
    const problems: string[] = [];
    for (const f of files.slice(0, 10)) {
      try {
        const body = await readFileText(f);
        add(f.name.replace(/\.[^.]+$/, ''), body);
      } catch (e) {
        const code = e instanceof FileReadError ? e.code : 'fail';
        problems.push(`${f.name}: ${t('study.err.' + code, { mb: MAX_FILE_MB })}`);
      }
    }
    setErr(problems.join('\n'));
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <div className="stack lg">
      {nb.sources.map((s) => (
        <div key={s.id} className="card row nowrap">
          <div className="grow" style={{ minWidth: 0 }}>
            <b style={{ overflowWrap: 'anywhere' }}>{s.name}</b>
            <p className="tiny muted">{t('study.chars', { n: s.text.length.toLocaleString() })}</p>
          </div>
          <SpeakButton text={s.text.slice(0, 6000)} />
          <button className="icon-btn" aria-label={t('delete')} onClick={() => upd((x) => { x.sources = x.sources.filter((y) => y.id !== s.id); })}><ITrash /></button>
        </div>
      ))}
      <div className={'card stack drop-zone' + (drag ? ' over' : '')}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles([...e.dataTransfer.files]); }}>
        <h3>{t('study.addSource')}</h3>
        <button className="btn ghost" onClick={() => fileRef.current?.click()} disabled={busy}><IUpload /> {busy ? t('study.reading') : t('study.upload')}</button>
        <p className="tiny muted">{t('study.types', { mb: MAX_FILE_MB })}</p>
        <input ref={fileRef} type="file" multiple accept={STUDY_TYPES} hidden onChange={(e) => onFiles([...(e.target.files || [])])} />
        {err && <p className="small" style={{ color: 'var(--warn)', whiteSpace: 'pre-line' }}>{err}</p>}
        <hr className="divider" />
        <Field label={t('study.sourceName')}><input id="src-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <textarea id="src-text" className="textarea" style={{ minHeight: 140 }} placeholder={t('study.pastePh')} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" onClick={() => { add(name, text); setText(''); setName(''); }} disabled={!text.trim()}>{t('study.paste')}</button>
      </div>
    </div>
  );
}

function Cards({ nb, upd }: { nb: Notebook; upd: Upd }) {
  const t = useT();
  const toast = useUI((s) => s.toast);
  const today = dayKey();
  const due = nb.cards.filter((c) => c.due <= today);
  const [reviewing, setReviewing] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [reviewed, setReviewed] = useState(0);
  const card = due[0];

  const generate = async () => {
    setErr('');
    setBusy(true);
    try {
      const res = await withThinking(() => askJSON<{ cards: { q: string; a: string }[] }>(
        `Create 12 high-quality flashcards from these sources for active recall. Questions short and specific; answers 1-2 sentences. Same language as the sources.
SOURCES:
${sourcesText(nb).slice(0, 40000)}
Reply with only JSON: {"cards":[{"q":"...","a":"..."}]}`));
      const cs = (res?.cards || []).filter((c) => c.q && c.a).slice(0, 30);
      upd((x) => {
        x.cards.push(...cs.map((c) => newCard(String(c.q), String(c.a))));
      });
    } catch (e) {
      setErr(t(aiErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const grade = (g: 0 | 1 | 2 | 3) => {
    if (!card) return;
    upd((x) => {
      const i = x.cards.findIndex((c) => c.id === card.id);
      if (i >= 0) x.cards[i] = reviewCard(x.cards[i], g);
    });
    setShow(false);
    const n = reviewed + 1;
    setReviewed(n);
    if (n === 5) {
      const got = earn(4, 'spark.review');
      if (got) toast(t('toast.done', { n: got }));
    }
  };

  if (reviewing && card) {
    return (
      <div className="stack lg">
        <p className="small muted">{t('study.due', { n: due.length })}</p>
        <div className="flash">
          <div>
            {card.front}
            {show && <div className="back">{card.back}</div>}
          </div>
        </div>
        {!show ? (
          <button className="btn block lg" onClick={() => setShow(true)}>{t('study.show')}</button>
        ) : (
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <button className="btn ghost" onClick={() => grade(0)}>{t('study.again')}</button>
            <button className="btn ghost" onClick={() => grade(1)}>{t('study.hard')}</button>
            <button className="btn" onClick={() => grade(2)}>{t('study.good')}</button>
            <button className="btn gold" onClick={() => grade(3)}>{t('study.easy')}</button>
          </div>
        )}
        <button className="btn link" onClick={() => setReviewing(false)}>{t('back')}</button>
      </div>
    );
  }

  return (
    <div className="stack lg">
      <div className="card row between">
        <div>
          <h3>{due.length ? t('study.due', { n: due.length }) : t('study.noDue')}</h3>
          <p className="small muted">{nb.cards.length} {t('study.cards').toLowerCase()}</p>
        </div>
        <button className="btn gold" disabled={!due.length} onClick={() => { setReviewing(true); setShow(false); }}>{t('study.review')}</button>
      </div>
      {aiReady() && nb.sources.length > 0 && (
        <button className="btn ghost" onClick={generate} disabled={busy}><IWand /> {busy ? t('thinking') : t('study.makeCards')}</button>
      )}
      {err && <p className="small" style={{ color: 'var(--warn)' }}>{err}</p>}
      <div className="card stack">
        <h3>{t('study.addCard')}</h3>
        <input id="card-front" className="input" placeholder={t('study.cardFront')} value={front} onChange={(e) => setFront(e.target.value)} />
        <textarea id="card-back" className="textarea" style={{ minHeight: 70 }} placeholder={t('study.cardBack')} value={back} onChange={(e) => setBack(e.target.value)} />
        <button className="btn" disabled={!front.trim() || !back.trim()} onClick={() => { upd((x) => { x.cards.push(newCard(front.trim(), back.trim())); }); setFront(''); setBack(''); }}>{t('add')}</button>
      </div>
      {nb.cards.length > 0 && (
        <details>
          <summary className="small muted" style={{ cursor: 'pointer' }}>{t('study.cards')} ({nb.cards.length})</summary>
          <div className="stack" style={{ marginTop: 10, gap: 6 }}>
            {nb.cards.map((c) => (
              <div key={c.id} className="row nowrap card" style={{ padding: 10 }}>
                <div className="grow small" style={{ minWidth: 0 }}><b>{c.front}</b><br /><span className="muted">{c.back}</span></div>
                <button className="icon-btn" aria-label={t('delete')} onClick={() => upd((x) => { x.cards = x.cards.filter((y) => y.id !== c.id); })}><ITrash /></button>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

interface Q { q: string; options: string[]; answer: number; topic: string; why: string }

function Quiz({ nb, upd }: { nb: Notebook; upd: Upd }) {
  const t = useT();
  const toast = useUI((s) => s.toast);
  const [qs, setQs] = useState<Q[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [finished, setFinished] = useState(false);

  if (!aiReady()) return <p className="card soft">{t('aiOff')}</p>;

  const start = async () => {
    setErr('');
    setBusy(true);
    try {
      const weak = nb.weakTopics.slice(-5).join(', ');
      const res = await withThinking(() => askJSON<{ questions: Q[] }>(
        `Write 5 multiple-choice questions (4 options each) testing understanding of these sources, not trivia. ${weak ? 'Include at least 2 on these weak topics: ' + weak + '.' : ''} Same language as the sources. "answer" is the 0-based index of the correct option; "topic" is a 2-4 word topic label; "why" explains the answer in one sentence.
SOURCES:
${sourcesText(nb).slice(0, 40000)}
Reply with only JSON: {"questions":[{"q":"...","options":["a","b","c","d"],"answer":0,"topic":"...","why":"..."}]}`));
      const list = (res?.questions || []).filter((q) => q.q && Array.isArray(q.options) && q.options.length >= 2).slice(0, 5);
      if (!list.length) throw new Error('empty');
      setQs(list);
      setI(0);
      setPicked(null);
      setWrong([]);
      setScore(0);
      setFinished(false);
    } catch (e) {
      setErr(t(aiErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const choose = (k: number) => {
    if (picked !== null || !qs) return;
    setPicked(k);
    if (k === Number(qs[i].answer)) setScore((s) => s + 1);
    else setWrong((w) => [...w, qs[i].topic]);
  };

  const next = () => {
    if (!qs) return;
    if (i + 1 < qs.length) {
      setI(i + 1);
      setPicked(null);
      return;
    }
    setFinished(true);
    const weak = Array.from(new Set(wrong));
    upd((x) => {
      x.quizzes.push({ date: dayKey(), score, total: qs.length, weak });
      x.weakTopics = Array.from(new Set([...x.weakTopics, ...weak])).slice(-12);
    });
    if (weak.length) {
      useApp.getState().mutate((d) => {
        weak.forEach((w) => d.tasks.push(newTask({ title: `${t('why.review').split(' ')[0]} · ${nb.title}: ${w}`, space: nb.space, estimateMin: 15, scheduledFor: addDays(dayKey(), 1), importance: 2, difficulty: 1 })));
      });
      toast(t('study.weakAdded'));
    }
    const got = earn(4, 'spark.review');
    if (got) toast(t('toast.done', { n: got }));
  };

  if (!qs || finished) {
    return (
      <div className="stack lg">
        {finished && qs && (
          <div className="card stack">
            <h2>{t('study.quizScore', { s: score, t: qs.length })}</h2>
            {wrong.length > 0 && <p className="small muted">{t('study.weak')}: {Array.from(new Set(wrong)).join(' · ')}</p>}
          </div>
        )}
        {nb.quizzes.length > 0 && !finished && <p className="small muted">{nb.quizzes.slice(-5).map((q) => `${q.score}/${q.total}`).join(' · ')}</p>}
        <button className="btn gold lg" onClick={start} disabled={busy}>{busy ? t('thinking') : t('study.quizStart')}</button>
        {err && <p className="small" style={{ color: 'var(--warn)' }}>{err}</p>}
      </div>
    );
  }

  const q = qs[i];
  return (
    <div className="stack lg">
      <p className="small muted num">{i + 1} / {qs.length}</p>
      <h2 style={{ lineHeight: 1.4 }}>{q.q}</h2>
      <div className="stack">
        {q.options.map((o, k) => (
          <button key={k} className={`opt ${picked !== null && k === Number(q.answer) ? 'right' : picked === k ? 'wrong' : ''}`} onClick={() => choose(k)} disabled={picked !== null}>{o}</button>
        ))}
      </div>
      {picked !== null && (
        <>
          <p className="card soft small">{q.why}</p>
          <button className="btn block" onClick={next}>{t('next')}</button>
        </>
      )}
    </div>
  );
}

function Ask({ nb, upd }: { nb: Notebook; upd: Upd }) {
  const t = useT();
  const [msg, setMsg] = useState('');
  const [live, setLive] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!aiReady()) return <p className="card soft">{t('aiOff')}</p>;
  const send = async () => {
    const q = msg.trim();
    if (!q) return;
    setMsg('');
    setErr('');
    upd((x) => {
      x.chat.push({ role: 'user', content: q });
    });
    setBusy(true);
    setLive('');
    const history = nb.chat.slice(-8);
    const rules = `You are a patient tutor. Answer ONLY from these sources; if the answer isn't there, say so. Keep answers short and clear, cite like [S1]. ${langLine()}
SOURCES:
${sourcesText(nb).slice(0, 45000)}`;
    try {
      const text = await withThinking(() => ask(q, { history: [{ role: 'user', content: rules }, { role: 'assistant', content: 'Understood.' }, ...history], onText: setLive }));
      upd((x) => {
        x.chat.push({ role: 'assistant', content: text });
        if (x.chat.length > 40) x.chat.splice(0, x.chat.length - 40);
      });
    } catch (e) {
      setErr(t(aiErrorKey(e)));
    } finally {
      setBusy(false);
      setLive('');
    }
  };
  return (
    <div className="stack lg">
      <div className="stack" style={{ display: 'grid' }}>
        {nb.chat.map((c, i) => <div key={i} className={`bubble ${c.role}`}>{c.content}</div>)}
        {busy && <div className="bubble assistant">{live || t('thinking')}</div>}
      </div>
      {err && <p className="small" style={{ color: 'var(--warn)' }}>{err}</p>}
      <textarea id="ask-q" className="textarea" style={{ minHeight: 70 }} placeholder={t('study.askPh')} value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
      <div className="row between">
        <MicButton onText={(s) => setMsg((x) => (x ? x + ' ' : '') + s)} />
        <div className="row">
          {nb.chat.length > 0 && <button className="btn link" onClick={() => upd((x) => { x.chat = []; })}>{t('delete')}</button>}
          <button className="btn" onClick={send} disabled={busy || !msg.trim()}>{t('study.ask')}</button>
        </div>
      </div>
    </div>
  );
}

function Explain({ nb }: { nb: Notebook }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!aiReady()) return <p className="card soft">{t('aiOff')}</p>;
  const go = async (simpler = false) => {
    if (!q.trim()) return;
    setErr('');
    setBusy(true);
    setOut('');
    try {
      await withThinking(() => ask(
        `Explain "${q}" ${simpler ? 'even more simply, like to a 12-year-old, with an everyday analogy' : 'in simple language with one concrete example and one everyday analogy'}. Use the sources where relevant (cite [S1]). Max 180 words. ${langLine()}
SOURCES:
${sourcesText(nb).slice(0, 30000)}`, { onText: setOut }));
    } catch (e) {
      setErr(t(aiErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack lg">
      <div className="row nowrap">
        <input id="explain-q" className="input grow" placeholder={t('study.explainPh')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
        <button className="btn" onClick={() => go()} disabled={busy || !q.trim()}>{t('study.explain')}</button>
      </div>
      {busy && !out && <p className="muted small">{t('thinking')}</p>}
      {err && <p className="small" style={{ color: 'var(--warn)' }}>{err}</p>}
      {out && (
        <>
          <div className="prose out">{out}</div>
          <div className="row">
            <SpeakButton text={out} />
            <button className="btn sm ghost" onClick={() => go(true)} disabled={busy}>{t('study.explain')} · {t('study.easy').toLowerCase()}</button>
          </div>
        </>
      )}
    </div>
  );
}
