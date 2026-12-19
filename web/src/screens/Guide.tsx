import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { useT, useUI, withThinking } from '../lib/ui';
import { aiErrorKey, aiReady } from '../lib/ai';
import { earn, newCard, newTask } from '../lib/engine';
import { addDays, dayKey } from '../lib/util';
import { LEVELS, XP, levelOf, makeGuide, makePractice, questLevels, readiness } from '../lib/guide';
import type { MCQ, QuestCard, StudyGuide } from '../lib/guide';
import type { Notebook } from '../lib/types';
import { sfx } from '../lib/games';

type Upd = (fn: (n: Notebook) => void) => void;

/** award XP once per key; small Sparks on top (daily cap applies) */
export function useAward(nb: Notebook, upd: Upd) {
  const toast = useUI((s) => s.toast);
  const t = useT();
  return (key: string, pts: number) => {
    if (nb.guideProgress?.done[key]) return false;
    upd((x) => {
      const p = (x.guideProgress ||= { xp: 0, done: {} });
      if (p.done[key]) return;
      p.done[key] = 1;
      p.xp += pts;
    });
    const got = earn(Math.max(1, Math.round(pts / 10)), 'spark.guide');
    if (got && pts >= 20) toast(t('toast.done', { n: got }));
    return true;
  };
}

/* ---------- building a guide ---------- */
export function BuildGuide({ nb, upd, compact, onStart }: { nb: Notebook; upd: Upd; compact?: boolean; onStart?: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState<'' | 'part1' | 'part2'>('');
  const [err, setErr] = useState('');
  if (!aiReady()) return <p className="card soft">{t('aiOff')}</p>;
  const go = async () => {
    setErr('');
    setBusy('part1');
    try {
      const g = await withThinking(() =>
        makeGuide(nb, (g1) => {
          upd((x) => { x.studyGuide = g1; x.guideProgress = { xp: 0, done: {} }; });
          setBusy('part2');
          onStart?.();
        }),
      );
      upd((x) => { x.studyGuide = { ...g, pending: undefined }; });
      sfx('win');
    } catch (e) {
      setErr(t(aiErrorKey(e)));
      upd((x) => { if (x.studyGuide?.pending) x.studyGuide.pending = undefined; });
    } finally {
      setBusy('');
    }
  };
  return (
    <div className={compact ? 'stack' : 'build-guide stack lg'}>
      {!compact && (
        <>
          <p className="eyebrow">{t('g.buildEyebrow')}</p>
          <h2>{t('g.buildTitle')}</h2>
          <ul className="build-list">
            <li>{t('g.buildL1')}</li><li>{t('g.buildL2')}</li><li>{t('g.buildL3')}</li><li>{t('g.buildL4')}</li>
          </ul>
        </>
      )}
      <button className="btn big" id="build-guide" onClick={go} disabled={!!busy || !nb.sources.length}>
        {busy === 'part1' ? t('g.writing1') : busy === 'part2' ? t('g.writing2') : nb.studyGuide ? t('g.rebuild') : t('g.build')}
      </button>
      {!nb.sources.length && <p className="small muted">{t('g.needMaterial')}</p>}
      {busy && <p className="small muted">{t('g.takes')}</p>}
      {err && <p className="small warn-text">{err}</p>}
    </div>
  );
}

/* ---------- Guide mode ---------- */
export function GuideView({ nb, upd, onQuest }: { nb: Notebook; upd: Upd; onQuest: () => void }) {
  const t = useT();
  const g = nb.studyGuide!;
  const p = nb.guideProgress || { xp: 0, done: {} };
  const award = useAward(nb, upd);
  const lang = useApp((s) => s.data.profile.lang);
  const ready = readiness(g, p);
  const lv = levelOf(p.xp);
  const [confirm, setConfirm] = useState(false);
  const next = g.sections.findIndex((_, i) => !p.done['sec-' + i]);

  const nav: { id: string; l: string; ok?: boolean }[] = [
    { id: 'g-map', l: t('g.map'), ok: !!p.done['map'] },
    ...g.sections.map((s, i) => ({ id: 'g-s' + i, l: `${i + 1}. ${s.title}`, ok: !!p.done['sec-' + i] })),
    { id: 'g-terms', l: t('g.terms') },
    ...(g.quiz?.length ? [{ id: 'g-quiz', l: t('g.quiz') }] : []),
    ...(g.think?.length ? [{ id: 'g-think', l: t('g.think') }] : []),
    ...(g.practice?.length ? [{ id: 'g-practice', l: t('g.practice') }] : []),
    { id: 'g-traps', l: t('g.traps') },
  ];
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const toCards = () => {
    const have = new Set(nb.cards.map((c) => c.front));
    const fresh = g.terms.filter((x) => !have.has(x.term));
    upd((x) => { x.cards.push(...fresh.map((f) => newCard(f.term, f.def))); });
    useUI.getState().toast(t('g.cardsAdded', { n: fresh.length }));
  };

  const schedule = () => {
    const left = g.sections.map((s, i) => ({ s, i })).filter(({ i }) => !p.done['sec-' + i]);
    useApp.getState().mutate((d) => {
      left.forEach(({ s }, k) => d.tasks.push(newTask({ title: `${nb.title}: ${s.title}`, space: nb.space, estimateMin: 25, scheduledFor: addDays(dayKey(), Math.floor(k / 2)), importance: 2 })));
    });
    useUI.getState().toast(t('study.sessionsMade', { n: left.length }));
  };

  return (
    <div className="guide" dir="auto">
      <header className="g-hero">
        <div className="g-hero-text">
          <h2 dir="auto">{g.title || nb.title}</h2>
          {g.hook && <p className="lede" dir="auto">{g.hook}</p>}
          <div className="row" style={{ gap: 8, marginTop: 14 }}>
            {next >= 0 ? (
              <button className="btn" onClick={() => jump('g-s' + next)}>{t('g.continue', { s: next + 1 })}</button>
            ) : (
              <button className="btn" onClick={() => jump('g-quiz')}>{t('g.testYourself')}</button>
            )}
            <button className="btn soft" onClick={onQuest}>{t('g.playQuest')}</button>
          </div>
        </div>
        <div className="g-meter" aria-live="polite">
          <div className="row between"><span>{t('g.level')} <b>{LEVELS[lang][lv]}</b></span><b className="num">{p.xp} XP</b></div>
          <div className="meter"><i style={{ width: `${ready}%` }} /></div>
          <div className="row between small muted"><span>{t('g.ready')}</span><b className="num ready-num">{ready}%</b></div>
        </div>
      </header>

      <nav className="g-nav" aria-label={t('g.sections')}>
        {nav.map((n) => <button key={n.id} className={n.ok ? 'ok' : ''} onClick={() => jump(n.id)} dir="auto">{n.l}</button>)}
      </nav>

      <section id="g-map" className="g-sec">
        <p className="eyebrow">{t('g.map')}</p>
        <h3>{t('g.story')}</h3>
        <p className="g-story" dir="auto">{g.story}</p>
        {g.map.length > 0 && (
          <ol className="route">
            {g.map.map((m, i) => (
              <li key={i}><b dir="auto">{m.t}</b><span dir="auto">{m.d}</span></li>
            ))}
          </ol>
        )}
        <DoneBtn on={!!p.done['map']} label={t('g.gotMap')} pts={XP.section} onClick={() => award('map', XP.section)} />
      </section>

      {g.sections.map((s, i) => (
        <section key={i} id={'g-s' + i} className="g-sec">
          <p className="eyebrow">{t('g.part', { n: i + 1, of: g.sections.length })}</p>
          <h3 dir="auto">{s.title}</h3>
          {s.why && <p className="muted" dir="auto">{s.why}</p>}
          <dl className="points">
            {s.points.map((pt, k) => (
              <div key={k}><dt dir="auto">{pt.h}</dt><dd dir="auto">{pt.t}</dd></div>
            ))}
          </dl>
          {s.example && (
            <details className="example">
              <summary dir="auto">{t('g.example')}: {s.example.title}</summary>
              <ol>{s.example.steps.map((x, k) => <li key={k} dir="auto">{x}</li>)}</ol>
            </details>
          )}
          {s.trick && <p className="trick" dir="auto"><span>{t('g.trick')}</span>{s.trick}</p>}
          {s.check.q && (
            <div className="g-check">
              <p className="eyebrow">{t('g.check')}</p>
              <Question q={s.check} onAnswer={(ok) => ok && award('chk-' + i, XP.check)} done={!!p.done['chk-' + i]} />
            </div>
          )}
          <DoneBtn on={!!p.done['sec-' + i]} label={t('g.doneSection')} pts={XP.section} onClick={() => award('sec-' + i, XP.section)} />
        </section>
      ))}

      <section id="g-terms" className="g-sec">
        <p className="eyebrow">{t('g.terms')}</p>
        <h3>{t('g.termsTitle')}</h3>
        <div className="terms">
          {g.terms.map((x, i) => (
            <div key={i}><b dir="auto">{x.term}</b><span dir="auto">{x.def}</span></div>
          ))}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn soft sm" onClick={toCards}>{t('g.toCards')}</button>
          <button className="btn soft sm" onClick={schedule}>{t('g.schedule')}</button>
        </div>
      </section>

      {!g.quiz && <section className="g-sec"><PracticeMissing nb={nb} upd={upd} /></section>}

      {!!g.quiz?.length && (
        <section id="g-quiz" className="g-sec">
          <p className="eyebrow">{t('g.quiz')}</p>
          <h3>{t('g.quizTitle', { n: g.quiz.length })}</h3>
          <QuizRun qs={g.quiz} prefix="q-" done={p.done} onRight={(i) => award('q-' + i, XP.quiz)} />
        </section>
      )}

      {!!g.think?.length && (
        <section id="g-think" className="g-sec">
          <p className="eyebrow">{t('g.think')}</p>
          <h3>{t('g.thinkTitle')}</h3>
          <p className="muted">{t('g.thinkHow')}</p>
          <div className="stack lg">
            {g.think.map((x, i) => <Think key={i} x={x} done={!!p.done['th-' + i]} onDone={() => award('th-' + i, XP.think)} />)}
          </div>
        </section>
      )}

      {!!g.practice?.length && (
        <section id="g-practice" className="g-sec">
          <p className="eyebrow">{t('g.practice')}</p>
          <h3>{t('g.practiceTitle')}</h3>
          <div className="stack lg">
            {g.practice.map((x, i) => <Practice key={i} n={i + 1} x={x} done={!!p.done['pr-' + i]} onDone={() => award('pr-' + i, XP.practice)} />)}
          </div>
        </section>
      )}

      <section id="g-traps" className="g-sec">
        <p className="eyebrow">{t('g.traps')}</p>
        <h3>{t('g.trapsTitle')}</h3>
        <div className="traps">
          {g.traps.map((x, i) => (
            <label key={i}>
              <input type="checkbox" checked={!!p.done['tr-' + i]} onChange={() => upd((n) => { const pp = (n.guideProgress ||= { xp: 0, done: {} }); if (pp.done['tr-' + i]) delete pp.done['tr-' + i]; else pp.done['tr-' + i] = 1; })} />
              <span dir="auto">{x}</span>
            </label>
          ))}
        </div>
      </section>

      <footer className="g-foot">
        {confirm ? (
          <div className="stack">
            <p className="small">{t('g.rebuildQ')}</p>
            <div className="row" style={{ gap: 8 }}>
              <BuildGuide nb={nb} upd={upd} compact />
              <button className="btn ghost sm" onClick={() => setConfirm(false)}>{t('cancel')}</button>
            </div>
          </div>
        ) : (
          <button className="btn link" onClick={() => setConfirm(true)}>{t('g.rebuild')}</button>
        )}
      </footer>
    </div>
  );
}

function PracticeMissing({ nb, upd }: { nb: Notebook; upd: Upd }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const g = nb.studyGuide!;
  if (g.pending && Date.now() - g.made < 180000) return <p className="muted writing">{t('g.writing2')}</p>;
  return (
    <div className="stack">
      <p className="muted">{t('g.practiceMissing')}</p>
      <button className="btn soft" disabled={busy} onClick={async () => {
        setBusy(true); setErr('');
        try { const g = await withThinking(() => makePractice(nb, nb.studyGuide!)); upd((x) => { x.studyGuide = g; }); }
        catch (e) { setErr(t(aiErrorKey(e))); }
        finally { setBusy(false); }
      }}>{busy ? t('g.writing2') : t('g.writePractice')}</button>
      {err && <p className="small warn-text">{err}</p>}
    </div>
  );
}

function DoneBtn({ on, label, pts, onClick }: { on: boolean; label: string; pts: number; onClick: () => void }) {
  return <button className={'done-btn' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on}>{on ? '✓ ' : ''}{label} {!on && <small>+{pts} XP</small>}</button>;
}

export function Question({ q, onAnswer, done }: { q: MCQ; onAnswer: (ok: boolean) => void; done?: boolean }) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [q]);
  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    sfx(ok ? 'ok' : 'bad');
    onAnswer(ok);
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="q-text" dir="auto">{q.q}{done && <span className="tag ok-tag"> ✓</span>}</p>
      {q.options.map((o, k) => (
        <button key={k} dir="auto" className={'choice' + (picked !== null && k === q.answer ? ' right' : picked === k ? ' wrong' : '')} disabled={picked !== null} onClick={() => pick(k)}>{o}</button>
      ))}
      {picked !== null && (
        <p className={'feedback ' + (picked === q.answer ? 'y' : 'n')} dir="auto">
          <b>{picked === q.answer ? t('g.right') : t('g.notQuite')}</b> {q.why}
        </p>
      )}
    </div>
  );
}

function QuizRun({ qs, prefix, done, onRight }: { qs: MCQ[]; prefix: string; done: Record<string, 1>; onRight: (i: number) => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(false);
  const fin = i >= qs.length;
  if (fin) {
    return (
      <div className="stack">
        <p className="big-score num">{score}/{qs.length}</p>
        <p className="muted">{t(score / qs.length >= 0.8 ? 'g.quizGreat' : score / qs.length >= 0.5 ? 'g.quizOk' : 'g.quizLow')}</p>
        <button className="btn soft" onClick={() => { setI(0); setScore(0); setAnswered(false); }}>{t('g.again')}</button>
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="row between small muted"><span>{t('g.qOf', { n: i + 1, of: qs.length })}</span><span>{t('g.score')} <b>{score}</b></span></div>
      <Question key={i} q={qs[i]} done={!!done[prefix + i]} onAnswer={(ok) => { setAnswered(true); if (ok) { setScore((s) => s + 1); onRight(i); } }} />
      <button className="btn" disabled={!answered} onClick={() => { setI(i + 1); setAnswered(false); }}>{t('g.nextQ')}</button>
    </div>
  );
}

function Think({ x, done, onDone }: { x: { q: string; model: string; points: string[] }; done: boolean; onDone: () => void }) {
  const t = useT();
  const [mine, setMine] = useState('');
  const [show, setShow] = useState(false);
  return (
    <div className="think">
      <p className="q-text" dir="auto">{x.q}</p>
      <textarea className="textarea" dir="auto" placeholder={t('g.yourAnswer')} value={mine} onChange={(e) => setMine(e.target.value)} />
      {!show ? (
        <button className="btn soft sm" onClick={() => setShow(true)}>{t('g.showModel')}</button>
      ) : (
        <div className="model">
          <p dir="auto">{x.model}</p>
          {x.points.length > 0 && (<><b className="small">{t('g.mustHave')}</b><ul>{x.points.map((p, k) => <li key={k} dir="auto">{p}</li>)}</ul></>)}
          <DoneBtn on={done} label={t('g.covered')} pts={XP.think} onClick={onDone} />
        </div>
      )}
    </div>
  );
}

function Practice({ n, x, done, onDone }: { n: number; x: { q: string; steps: string[]; answer: string }; done: boolean; onDone: () => void }) {
  const t = useT();
  const [shown, setShown] = useState(0);
  return (
    <div className="practice">
      <p className="q-text" dir="auto"><span className="pn">{n}</span>{x.q}</p>
      {shown > 0 && <ol className="steps">{x.steps.slice(0, shown).map((s, k) => <li key={k} dir="auto">{s}</li>)}</ol>}
      {shown > x.steps.length - 1 && x.answer && <p className="answer" dir="auto"><b>{t('g.answer')}</b> {x.answer}</p>}
      <div className="row" style={{ gap: 8 }}>
        {shown < x.steps.length && <button className="btn soft sm" onClick={() => setShown(shown + 1)}>{shown === 0 ? t('g.firstStep') : t('g.nextStep')}</button>}
        {shown >= x.steps.length && <DoneBtn on={done} label={t('g.solved')} pts={XP.practice} onClick={onDone} />}
      </div>
    </div>
  );
}

/* ---------- Quest mode ---------- */
export function QuestView({ nb, upd }: { nb: Notebook; upd: Upd }) {
  const t = useT();
  const g = nb.studyGuide!;
  const p = nb.guideProgress || { xp: 0, done: {} };
  const levels = useMemo(() => questLevels(g), [g]);
  const [playing, setPlaying] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  const award = useAward(nb, upd);
  const nextLv = levels.findIndex((_, i) => !p.done['lv-' + i]);

  if (playing !== null) {
    return <Level lv={levels[playing]} n={playing} onExit={() => setPlaying(null)} onFinish={(ok) => { if (ok) award('lv-' + playing, XP.level); }} onNext={playing + 1 < levels.length ? () => setPlaying(playing + 1) : undefined} />;
  }
  if (sheet) return <RevisionSheet g={g} onBack={() => setSheet(false)} />;

  return (
    <div className="quest">
      <div className="row between">
        <p className="muted small">{t('g.questHow')}</p>
        <button className="btn soft sm" onClick={() => setSheet(true)}>{t('g.sheet')}</button>
      </div>
      <ol className="path">
        {levels.map((lv, i) => {
          const done = !!p.done['lv-' + i];
          return (
            <li key={i}>
              <button className={'lv' + (done ? ' done' : '') + (i === nextLv ? ' next' : '') + (lv.boss ? ' boss' : '') + (lv.hard ? ' hard' : '')} onClick={() => setPlaying(i)}>
                <span className="n">{done ? '✓' : lv.boss ? '⚔' : lv.hard ? '★' : i + 1 - levels.slice(0, i).filter((x) => x.boss || x.hard).length}</span>
                <span className="lv-t">
                  <b dir="auto">{lv.boss ? t('g.boss') + ': ' : lv.hard ? '' : ''}{lv.hard ? t('g.hard') : lv.title}</b>
                  <small>{t('g.cardsN', { n: lv.cards.length })}{i === nextLv ? ' · ' + t('g.upNext') : ''}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Level({ lv, n, onExit, onFinish, onNext }: { lv: { title: string; boss?: boolean; hard?: boolean; cards: QuestCard[] }; n: number; onExit: () => void; onFinish: (passed: boolean) => void; onNext?: () => void }) {
  const t = useT();
  const [queue, setQueue] = useState<QuestCard[]>(lv.cards);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [streak, setStreak] = useState(0);
  const [missed, setMissed] = useState(0);
  const total = lv.cards.filter((c) => c.kind === 'q').length;
  const card = queue[i];
  const finished = i >= queue.length;
  const reported = useRef(false);
  useEffect(() => { setQueue(lv.cards); setI(0); setPicked(null); setRight(0); setStreak(0); setMissed(0); reported.current = false; }, [n]);
  useEffect(() => {
    if (finished && !reported.current) {
      reported.current = true;
      const passed = total === 0 || right / Math.max(1, total) >= 0.6;
      if (passed) sfx('win');
      onFinish(passed);
    }
  }, [finished]);

  const next = () => { setPicked(null); setI(i + 1); };
  const choose = (k: number) => {
    if (picked !== null || card.kind !== 'q') return;
    setPicked(k);
    const ok = k === card.answer;
    sfx(ok ? 'ok' : 'bad');
    if (ok) { setStreak((s) => s + 1); if (!queue.slice(0, i).some((c) => c === card)) setRight((r) => r + 1); }
    else {
      setStreak(0);
      setMissed((m) => m + 1);
      if (queue.filter((c) => c === card).length < 2) setQueue((qq) => [...qq, card]); // a wrong one comes back once, at the end
    }
  };

  const pct = Math.min(100, Math.round((i / queue.length) * 100));
  if (finished) {
    const passed = total === 0 || right / Math.max(1, total) >= 0.6;
    return (
      <div className="card stack level-end" style={{ textAlign: 'center', justifyItems: 'center' }}>
        <p className="eyebrow">{lv.boss ? t('g.boss') : lv.hard ? t('g.hard') : t('g.levelN', { n: n + 1 })}</p>
        <p className="big-score num">{right}/{total}</p>
        <h3>{passed ? t('g.levelPassed') : t('g.levelRetry')}</h3>
        {missed > 0 && <p className="muted small">{t('g.cameBack', { n: missed })}</p>}
        <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
          {passed && onNext ? <button className="btn" onClick={onNext}>{t('g.nextLevel')}</button> : <button className="btn" onClick={() => { setQueue(lv.cards); setI(0); setRight(0); setMissed(0); reported.current = false; }}>{t('g.again')}</button>}
          <button className="btn soft" onClick={onExit}>{t('g.toPath')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="level stack lg">
      <div className="row nowrap level-top">
        <button className="btn sm soft" onClick={onExit}>{t('g.toPath')}</button>
        <div className="meter grow"><i style={{ width: pct + '%' }} /></div>
        {streak >= 2 && <span className="tag combo">🔥 {streak}</span>}
      </div>
      {card.kind === 'learn' ? (
        <div className="qcard" key={i}>
          <p className="eyebrow">{t('g.learn')}</p>
          <h3 dir="auto">{card.title}</h3>
          {card.body.map((b, k) => <p key={k} dir="auto">{b}</p>)}
          {card.trick && <p className="trick" dir="auto"><span>{t('g.trick')}</span>{card.trick}</p>}
          <button className="btn big" onClick={next} autoFocus>{t('g.gotIt')}</button>
        </div>
      ) : (
        <div className="qcard" key={i}>
          <p className="eyebrow">{lv.boss ? t('g.boss') : t('g.question')}</p>
          <p className="q-text big" dir="auto">{card.q}</p>
          {card.options.map((o, k) => (
            <button key={k} dir="auto" className={'choice' + (picked !== null && k === card.answer ? ' right' : picked === k ? ' wrong' : '')} disabled={picked !== null} onClick={() => choose(k)}>{o}</button>
          ))}
          {picked !== null && (
            <>
              <p className={'feedback ' + (picked === card.answer ? 'y' : 'n')} dir="auto"><b>{picked === card.answer ? t('g.right') : t('g.notQuite')}</b> {card.why}</p>
              <button className="btn big" onClick={next} autoFocus>{t('g.continueBtn')}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function RevisionSheet({ g, onBack }: { g: StudyGuide; onBack: () => void }) {
  const t = useT();
  return (
    <div className="stack lg">
      <button className="btn sm soft" style={{ justifySelf: 'start' }} onClick={onBack}>{t('g.toPath')}</button>
      <h3>{t('g.sheet')}</h3>
      <p className="muted small">{t('g.sheetHow')}</p>
      {g.sections.map((s, i) => (
        <div key={i} className="sheet-card">
          <b dir="auto">{i + 1}. {s.title}</b>
          <ul>{s.points.map((p, k) => <li key={k} dir="auto"><b>{p.h}</b> {p.t}</li>)}</ul>
          {s.trick && <p className="trick small" dir="auto"><span>{t('g.trick')}</span>{s.trick}</p>}
        </div>
      ))}
    </div>
  );
}
