import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { useT, useUI, withThinking } from '../lib/ui';
import { aiErrorKey, aiReady } from '../lib/ai';
import { earn } from '../lib/engine';
import { aiPack, best, gameSources, muted, packFor, setBest, setMuted, sfx, shuffle } from '../lib/games';
import type { Fact, MCQ, Pack, TF } from '../lib/games';
import { SpeakButton } from '../components/ui';
import { Rafiq } from '../components/Rafiq';

type Game = 'reels' | 'swipe' | 'boss';
const SRC_KEY = 'rafiq-game-src';
const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

export function Games() {
  const t = useT();
  const notebooks = useApp((s) => s.data.notebooks);
  const notes = useApp((s) => s.data.notes);
  const setTab = useUI((s) => s.setTab);
  const toast = useUI((s) => s.toast);
  const sources = useMemo(() => gameSources(notebooks, notes, t('games.allNotes')), [notebooks, notes, t]);
  const [srcId, setSrcId] = useState(() => lsGet(SRC_KEY));
  const src = sources.find((s) => s.id === srcId) || sources[0];
  const [pack, setPack] = useState<Pack | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [quiet, setQuiet] = useState(muted());

  useEffect(() => {
    setPack(src ? packFor(src) : null);
    setErr('');
  }, [src?.id, src?.sig]);

  const make = async () => {
    if (!src) return;
    setErr('');
    setBusy(true);
    try {
      setPack(await withThinking(() => aiPack(src)));
      sfx('win');
    } catch (e) {
      setErr(t(aiErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const finish = (g: Game, score: number, sparks: number) => {
    const rec = setBest(g, score);
    const got = sparks > 0 ? earn(sparks, 'spark.game') : 0;
    if (got) toast(t('toast.done', { n: got }) + (rec ? ' · ' + t('games.newBest') : ''));
    else if (sparks > 0) toast(t('spark.cap'));
    else if (rec) toast(t('games.newBest'));
  };

  if (game && pack && src) {
    const exit = () => setGame(null);
    if (game === 'reels') return <Reels pack={pack} onExit={exit} onDone={(s, r) => finish('reels', s, r)} />;
    if (game === 'swipe') return <Swipe pack={pack} onExit={exit} onDone={(s, r) => finish('swipe', s, r)} />;
    return <Boss pack={pack} name={src.title} onExit={exit} onDone={(s, r) => finish('boss', s, r)} />;
  }

  const can = { reels: (pack?.facts.length || 0) >= 3, swipe: (pack?.tf.length || 0) >= 3, boss: (pack?.mcq.length || 0) >= 3 };
  const GAMES: { id: Game; e: string }[] = [{ id: 'reels', e: '📱' }, { id: 'swipe', e: '👆' }, { id: 'boss', e: '🐉' }];

  return (
    <div className="stack xl games">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('games.title')}</h1>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm soft" aria-pressed={!quiet} onClick={() => { setMuted(!quiet); setQuiet(!quiet); if (quiet) sfx('pop'); }}>
            {quiet ? '🔇' : '🔊'} {t(quiet ? 'games.soundOff' : 'games.soundOn')}
          </button>
          <button className="btn sm soft" onClick={() => setTab('study')}>{t('notes.toStudy')}</button>
        </div>
      </div>
      <p className="muted">{t('games.intro')}</p>

      {!sources.length ? (
        <div className="card soft stack">
          <p>{t('games.empty')}</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm" onClick={() => setTab('study')}>{t('notes.toStudy')}</button>
            <button className="btn sm soft" onClick={() => setTab('notes')}>{t('study.toNotes')}</button>
          </div>
        </div>
      ) : (
        <div className="card stack">
          <label className="stack" style={{ gap: 6 }}>
            <span className="small muted">{t('games.from')}</span>
            <select id="game-src" className="input" value={src?.id} onChange={(e) => { setSrcId(e.target.value); lsSet(SRC_KEY, e.target.value); }}>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>{(s.kind === 'notebook' ? '📚 ' : '📝 ') + s.title}</option>
              ))}
            </select>
          </label>
          <p className="small muted" id="pack-state">
            {pack ? t(pack.ai ? 'games.packAi' : 'games.packCards') : t(aiReady() ? 'games.packNone' : 'games.needCards')}
          </p>
          {aiReady() && src?.text.trim() && (
            <button className="btn" id="make-pack" onClick={make} disabled={busy}>✨ {t(pack?.ai ? 'games.remake' : 'games.make')}</button>
          )}
          {busy && <p className="small muted">{t('games.making')}</p>}
          {err && <p className="small" style={{ color: 'var(--danger)' }}>{err}</p>}
        </div>
      )}

      {sources.length > 0 && (
        <div className="game-grid">
          {GAMES.map(({ id, e }) => (
            <button key={id} className="game-tile" data-game={id} disabled={!can[id]} onClick={() => { sfx('pop'); setGame(id); }}>
              <span className="game-emoji" aria-hidden="true">{e}</span>
              <span className="t">{t('games.' + id)}</span>
              <span className="small muted">{t('games.' + id + 'Desc')}</span>
              {best(id) > 0 && <span className="tag gold">{t('games.best', { n: best(id) })}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- shared bits ---------- */
function Top({ onExit, children }: { onExit: () => void; children?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="row game-top">
      <button className="btn sm soft" onClick={onExit}>✕ {t('games.exit')}</button>
      <div className="row" style={{ gap: 10 }}>{children}</div>
    </div>
  );
}

function End({ emoji, title, lines, onAgain, onExit }: { emoji: string; title: string; lines: string[]; onAgain: () => void; onExit: () => void }) {
  const t = useT();
  return (
    <div className="card stack game-end" style={{ textAlign: 'center', justifyItems: 'center' }}>
      <div className="game-emoji big" aria-hidden="true">{emoji}</div>
      <h2>{title}</h2>
      {lines.map((l) => <p key={l} className="muted">{l}</p>)}
      <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
        <button className="btn" onClick={onAgain}>{t('games.again')}</button>
        <button className="btn soft" onClick={onExit}>{t('games.back')}</button>
      </div>
    </div>
  );
}

function Choices({ q, onAnswer }: { q: MCQ; onAnswer: (right: boolean) => void }) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [q]);
  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    sfx(ok ? 'ok' : 'bad');
    setTimeout(() => onAnswer(ok), ok ? 650 : 1700);
  };
  return (
    <div className="stack">
      <p className="game-q" dir="auto">{q.q}</p>
      <div className="stack" style={{ gap: 8 }}>
        {q.options.map((o, k) => (
          <button key={k} dir="auto" className={'choice' + (picked !== null && k === q.answer ? ' right' : picked === k ? ' wrong' : '')} onClick={() => pick(k)} disabled={picked !== null}>{o}</button>
        ))}
      </div>
      {picked !== null && picked !== q.answer && q.why && <p className="small muted" dir="auto">{t('games.why')} {q.why}</p>}
    </div>
  );
}

/* ---------- Study Reels ---------- */
type Reel = { kind: 'fact'; f: Fact } | { kind: 'mcq'; q: MCQ } | { kind: 'tf'; q: TF };
const REEL_MS = 15000;

function buildReels(p: Pack): Reel[] {
  const facts = shuffle(p.facts).slice(0, 15);
  const mcq = shuffle(p.mcq);
  const tf = shuffle(p.tf);
  const out: Reel[] = [];
  facts.forEach((f, i) => {
    out.push({ kind: 'fact', f });
    if ((i + 1) % 5 === 0) {
      const k = (i + 1) / 5;
      const q = k % 2 ? mcq.shift() : tf.shift();
      if (q) out.push('options' in q ? { kind: 'mcq', q } : { kind: 'tf', q: q as TF });
      else if (mcq.length) out.push({ kind: 'mcq', q: mcq.shift()! });
    }
  });
  if (!out.some((x) => x.kind !== 'fact')) {
    if (mcq.length) out.push({ kind: 'mcq', q: mcq[0] });
    else if (tf.length) out.push({ kind: 'tf', q: tf[0] });
  }
  return out;
}

function Reels({ pack, onExit, onDone }: { pack: Pack; onExit: () => void; onDone: (score: number, sparks: number) => void }) {
  const t = useT();
  const [items, setItems] = useState(() => buildReels(pack));
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(REEL_MS);
  const [right, setRight] = useState(0);
  const [quizzes, setQuizzes] = useState(0);
  const [over, setOver] = useState(false);
  const startY = useRef<number | null>(null);
  const item = items[i];

  const next = (extra = 0) => {
    if (i + 1 >= items.length) {
      setOver(true);
      sfx('win');
      const watched = items.filter((x) => x.kind === 'fact').length;
      const r = right + extra;
      onDone(watched + r * 5, Math.min(6, 1 + r));
      return;
    }
    sfx('pop');
    setI(i + 1);
    setLeft(REEL_MS);
  };

  useEffect(() => {
    if (over || paused || !item || item.kind !== 'fact') return;
    const id = setInterval(() => setLeft((l) => l - 100), 100);
    return () => clearInterval(id);
  }, [i, paused, over, item?.kind]);
  useEffect(() => {
    if (left <= 0) next();
  }, [left]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (item?.kind !== 'fact' || over) return;
      if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); next(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const answered = (ok: boolean) => {
    setQuizzes((n) => n + 1);
    if (ok) setRight((n) => n + 1);
    next(ok ? 1 : 0);
  };

  if (over) {
    const watched = items.filter((x) => x.kind === 'fact').length;
    return (
      <End emoji="📱" title={t('games.reelsDone')} lines={[t('games.reelsStats', { n: watched, r: right, q: quizzes })]}
        onAgain={() => { setItems(buildReels(pack)); setI(0); setRight(0); setQuizzes(0); setOver(false); setLeft(REEL_MS); }} onExit={onExit} />
    );
  }

  return (
    <div className="stack lg">
      <Top onExit={onExit}><span className="tag">{i + 1}/{items.length}</span></Top>
      <div className="reel-bars" aria-hidden="true">
        {items.map((x, k) => <span key={k} className={k < i ? 'done' : ''} style={k === i && x.kind === 'fact' ? { ['--p' as string]: 1 - left / REEL_MS } : undefined} />)}
      </div>
      {item.kind === 'fact' ? (
        <div className={'reel' + (paused ? ' paused' : '')} key={i} dir="auto"
          onPointerDown={(e) => { startY.current = e.clientY; }}
          onPointerUp={(e) => {
            const dy = startY.current === null ? 0 : startY.current - e.clientY;
            startY.current = null;
            if (dy > 50) next();
            else if (Math.abs(dy) < 8) setPaused((p) => !p);
          }}
          onWheel={(e) => { if (e.deltaY > 30) next(); }}>
          <div className="reel-emoji" aria-hidden="true">{item.f.e}</div>
          {item.f.h && <div className="reel-hook">{item.f.h}</div>}
          <div className="reel-text">{item.f.t}</div>
          {paused && <div className="reel-paused">⏸ {t('games.paused')}</div>}
        </div>
      ) : (
        <div className="reel quiz" key={i}>
          <div className="tag gold">⚡ {t('games.pop')}</div>
          {item.kind === 'mcq' ? <Choices q={item.q} onAnswer={answered} /> : <TFQuestion q={item.q} onAnswer={answered} />}
        </div>
      )}
      {item.kind === 'fact' && (
        <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
          <SpeakButton text={(item.f.h ? item.f.h + '. ' : '') + item.f.t} />
          <button className="btn soft" id="reel-next" onClick={() => next()}>{t('games.next')} ↓</button>
        </div>
      )}
      {item.kind === 'fact' && <p className="small muted" style={{ textAlign: 'center' }}>{t('games.reelsHint')}</p>}
    </div>
  );
}

function TFQuestion({ q, onAnswer }: { q: TF; onAnswer: (ok: boolean) => void }) {
  const t = useT();
  const [picked, setPicked] = useState<boolean | null>(null);
  const pick = (v: boolean) => {
    if (picked !== null) return;
    setPicked(v);
    const ok = v === q.ok;
    sfx(ok ? 'ok' : 'bad');
    setTimeout(() => onAnswer(ok), ok ? 650 : 1700);
  };
  return (
    <div className="stack">
      <p className="game-q" dir="auto">{q.s}</p>
      <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
        <button className={'choice tf' + (picked !== null && !q.ok ? ' right' : picked === false ? ' wrong' : '')} onClick={() => pick(false)} disabled={picked !== null}>✗ {t('games.false')}</button>
        <button className={'choice tf' + (picked !== null && q.ok ? ' right' : picked === true ? ' wrong' : '')} onClick={() => pick(true)} disabled={picked !== null}>✓ {t('games.true')}</button>
      </div>
      {picked !== null && picked !== q.ok && q.why && <p className="small muted" dir="auto">{t('games.why')} {q.why}</p>}
    </div>
  );
}

/* ---------- Speed Swipe ---------- */
const SWIPE_S = 45;

function Swipe({ pack, onExit, onDone }: { pack: Pack; onExit: () => void; onDone: (score: number, sparks: number) => void }) {
  const t = useT();
  const [deck, setDeck] = useState(() => shuffle(pack.tf));
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [missed, setMissed] = useState<TF[]>([]);
  const [time, setTime] = useState(SWIPE_S);
  const [started, setStarted] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; why?: string } | null>(null);
  const [dx, setDx] = useState(0);
  const x0 = useRef<number | null>(null);
  const over = started && time <= 0;
  const card = deck[i % deck.length];
  const mult = 1 + Math.floor(combo / 3);

  useEffect(() => {
    if (!started || over) return;
    const id = setInterval(() => setTime((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [started, over]);
  useEffect(() => {
    if (over) {
      sfx('win');
      onDone(score, Math.min(6, Math.floor(correct / 3)));
    }
  }, [over]);

  const answer = (v: boolean) => {
    if (!started || over || flash) return;
    const ok = v === card.ok;
    sfx(ok ? 'ok' : 'bad');
    if (ok) {
      setScore((s) => s + 10 * mult);
      setCombo((c) => c + 1);
      setCorrect((c) => c + 1);
    } else {
      setCombo(0);
      setMissed((m) => [...m, card]);
    }
    setFlash({ ok, why: ok ? undefined : card.why });
    setTimeout(() => {
      setFlash(null);
      setDx(0);
      if ((i + 1) % deck.length === 0) setDeck(shuffle(pack.tf));
      setI((n) => n + 1);
    }, ok ? 250 : 1300);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') answer(true);
      if (e.key === 'ArrowLeft') answer(false);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const restart = () => { setDeck(shuffle(pack.tf)); setI(0); setScore(0); setCombo(0); setCorrect(0); setMissed([]); setTime(SWIPE_S); setStarted(true); };

  if (over) {
    return (
      <div className="stack lg">
        <End emoji="👆" title={t('games.score', { n: score })} lines={[t('games.swipeStats', { r: correct, n: i, b: best('swipe') })]} onAgain={restart} onExit={onExit} />
        {missed.length > 0 && (
          <div className="card soft stack">
            <b>{t('games.review')}</b>
            {missed.slice(0, 8).map((m, k) => (
              <p key={k} className="small" dir="auto">{m.ok ? '✓' : '✗'} {m.s}{m.why ? ' — ' + m.why : ''}</p>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!started) {
    return (
      <div className="stack lg">
        <Top onExit={onExit} />
        <div className="card stack" style={{ textAlign: 'center', justifyItems: 'center' }}>
          <div className="game-emoji big" aria-hidden="true">👆</div>
          <h2>{t('games.swipe')}</h2>
          <p className="muted">{t('games.swipeHow', { s: SWIPE_S })}</p>
          <button className="btn" id="swipe-go" onClick={() => { sfx('pop'); setStarted(true); }}>{t('games.go')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack lg">
      <Top onExit={onExit}>
        <span className="tag num">⏱ {time}s</span>
        <span className="tag gold num" id="swipe-score">{score}</span>
        {mult > 1 && <span className="tag combo">🔥 x{mult}</span>}
      </Top>
      <div className="swipe-zone">
        <div className={'swipe-card' + (flash ? (flash.ok ? ' good' : ' bad') : '')} key={i} dir="auto"
          style={{ transform: `translateX(${dx}px) rotate(${dx / 20}deg)` }}
          onPointerDown={(e) => { x0.current = e.clientX; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { if (x0.current !== null) setDx(e.clientX - x0.current); }}
          onPointerUp={() => { const d = dx; x0.current = null; if (d > 80) answer(true); else if (d < -80) answer(false); else setDx(0); }}>
          <p className="game-q">{card.s}</p>
          {flash && !flash.ok && <p className="small" style={{ marginTop: 12 }}>{t('games.nope')}{flash.why ? ' ' + flash.why : ''}</p>}
        </div>
      </div>
      <div className="row" style={{ gap: 12, justifyContent: 'center' }}>
        <button className="choice tf big" id="swipe-no" onClick={() => answer(false)}>✗ {t('games.false')}</button>
        <button className="choice tf big" id="swipe-yes" onClick={() => answer(true)}>✓ {t('games.true')}</button>
      </div>
      <p className="small muted" style={{ textAlign: 'center' }}>{t('games.swipeHint')}</p>
    </div>
  );
}

/* ---------- Boss Battle ---------- */
const BOSSES = ['🐉', '👾', '🐙', '🦖', '🌪️', '🦂'];
const HEARTS = 3;

function Boss({ pack, name, onExit, onDone }: { pack: Pack; name: string; onExit: () => void; onDone: (score: number, sparks: number) => void }) {
  const t = useT();
  const maxHp = Math.min(Math.max(pack.mcq.length, 4), 8) * 10;
  const [qs, setQs] = useState(() => shuffle(pack.mcq));
  const [i, setI] = useState(0);
  const [hp, setHp] = useState(maxHp);
  const [hearts, setHearts] = useState(HEARTS);
  const [hit, setHit] = useState<'' | 'boss' | 'me' | 'crit'>('');
  const [asked, setAsked] = useState(() => Date.now());
  const [right, setRight] = useState(0);
  const boss = useMemo(() => BOSSES[Math.floor(Math.random() * BOSSES.length)], []);
  const won = hp <= 0;
  const lost = hearts <= 0;

  useEffect(() => {
    if (won) { sfx('win'); onDone(right * 10 + hearts * 20, 6); }
    else if (lost) onDone(right * 10, 2);
  }, [won, lost]);

  const answered = (ok: boolean) => {
    if (ok) {
      const crit = Date.now() - asked < 6000;
      sfx('hit');
      setHp((h) => Math.max(0, h - (crit ? 15 : 10)));
      setRight((n) => n + 1);
      setHit(crit ? 'crit' : 'boss');
    } else {
      setHearts((h) => h - 1);
      setHit('me');
    }
    setTimeout(() => setHit(''), 600);
    if ((i + 1) % qs.length === 0) setQs(shuffle(pack.mcq));
    setI((n) => n + 1);
    setAsked(Date.now());
  };

  const again = () => { setQs(shuffle(pack.mcq)); setI(0); setHp(maxHp); setHearts(HEARTS); setRight(0); setAsked(Date.now()); };

  if (won || lost) {
    return (
      <div className="stack lg">
        <div style={{ display: 'grid', placeItems: 'center' }}><Rafiq pose={won ? 'cheer' : 'calm'} size={120} /></div>
        <End emoji={won ? '🏆' : boss} title={t(won ? 'games.bossWin' : 'games.bossLose', { b: name })}
          lines={[t('games.bossStats', { r: right })]} onAgain={again} onExit={onExit} />
      </div>
    );
  }

  return (
    <div className="stack lg">
      <Top onExit={onExit}><span className="tag" aria-label={t('games.hearts', { n: hearts })}>{'❤️'.repeat(hearts)}{'🤍'.repeat(HEARTS - hearts)}</span></Top>
      <div className="arena">
        <div className={'fighter me' + (hit === 'me' ? ' shake' : '')}>
          <Rafiq pose={hit === 'boss' || hit === 'crit' ? 'cheer' : 'focus'} size={88} />
        </div>
        <div className="vs" aria-hidden="true">⚔️</div>
        <div className={'fighter boss' + (hit === 'boss' || hit === 'crit' ? ' shake' : '')}>
          <div className="boss-emoji" aria-hidden="true">{boss}</div>
          {hit === 'crit' && <div className="crit">{t('games.crit')}</div>}
        </div>
      </div>
      <div className="stack" style={{ gap: 4 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b dir="auto">{t('games.bossName', { b: name })}</b>
          <span className="small muted num" id="boss-hp">{hp}/{maxHp}</span>
        </div>
        <div className="hpbar"><span style={{ width: `${(hp / maxHp) * 100}%` }} /></div>
      </div>
      <div className="card"><Choices key={i} q={qs[i % qs.length]} onAnswer={answered} /></div>
      <p className="small muted" style={{ textAlign: 'center' }}>{t('games.bossHint')}</p>
    </div>
  );
}
