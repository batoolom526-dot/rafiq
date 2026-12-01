import { useEffect, useMemo, useState } from 'react';
import { useApp, todayCheckin } from '../lib/store';
import { useT, useUI, useEnergy, withThinking } from '../lib/ui';
import { buildPlan, earn, momentum, poseFor, recommend } from '../lib/engine';
import { motivationLine, aiLinePrompt } from '../lib/motivation';
import { freshLine, postpone } from '../lib/actions';
import { aiReady } from '../lib/ai';
import { dayKey, fmtClock, isArabicText } from '../lib/util';
import type { Energy } from '../lib/types';
import { Rafiq } from '../components/Rafiq';
import { SpeakButton } from '../components/ui';
import { IPlay, IPlus, IRefresh, IWand } from '../components/Icons';

/* Energy as a battery level: 4 bars = high ... 0 = overwhelmed. Reads at a glance, no emoji. */
const ENERGIES: { e: Energy; bars: number }[] = [
  { e: 'high', bars: 4 }, { e: 'normal', bars: 3 }, { e: 'low', bars: 1 }, { e: 'scattered', bars: 2 }, { e: 'overwhelmed', bars: 0 },
];
function Battery({ bars, scattered }: { bars: number; scattered?: boolean }) {
  return (
    <svg viewBox="0 0 22 12" aria-hidden="true">
      <rect x="0.75" y="0.75" width="18" height="10.5" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <rect x="19.6" y="3.6" width="1.6" height="4.8" rx=".8" fill="currentColor" />
      {Array.from({ length: 4 }, (_, i) => (
        <rect key={i} x={2.6 + i * 4} y="2.6" width="3" height="6.8" rx=".8" fill="currentColor"
          opacity={i < bars ? (scattered && i % 2 ? 0.35 : 1) : 0.14} />
      ))}
    </svg>
  );
}
const TIMES = [30, 60, 120, 180, 240];

export function Today({ banner }: { banner: string | null }) {
  const t = useT();
  const data = useApp((s) => s.data);
  const mutate = useApp((s) => s.mutate);
  const { open, setOverwhelm, thinking, celebrateUntil, toast } = useUI();
  const energy = useEnergy();
  const checkin = todayCheckin(data);
  const [nonce, setNonce] = useState(0);
  const [aiLine, setAiLine] = useState<string | null>(null);
  const [lineBusy, setLineBusy] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const rec = useMemo(() => recommend(data, energy), [data, energy]);
  const plan = useMemo(() => buildPlan(data, energy, checkin?.availableMin ?? 120), [data, energy, checkin?.availableMin]);
  const line = useMemo(() => motivationLine(data, energy, nonce), [data.memories.length, data.dialect, energy, nonce, data.profile.lang]);
  const away = Date.now() - data.prevOpen > 3 * 86400000;
  const pose = poseFor(data, { focusing: data.focus.phase === 'focus', thinking: thinking > 0, celebrating: Date.now() < celebrateUntil, energy, away });
  const lang = data.profile.lang;

  const h = new Date().getHours();
  const greet = h < 5 ? 'greet.night' : h < 12 ? 'greet.morning' : h < 17 ? 'greet.afternoon' : h < 22 ? 'greet.evening' : 'greet.night';
  const dateLine = new Date().toLocaleDateString(lang === 'ar' ? 'ar' : 'en', { weekday: 'long', day: 'numeric', month: 'long' });

  const setEnergy = (e: Energy) => {
    const first = !checkin;
    mutate((d) => {
      const c = d.checkins.find((x) => x.date === dayKey());
      if (c) {
        c.energy = e;
        c.ts = Date.now();
      } else d.checkins.push({ date: dayKey(), energy: e, availableMin: 120, ts: Date.now() });
      if (d.checkins.length > 400) d.checkins.splice(0, d.checkins.length - 400);
    });
    if (first) {
      const got = earn(2, 'spark.checkin');
      if (got) toast(t('toast.done', { n: got }));
    }
    if (e === 'overwhelmed') setOverwhelm(true);
  };
  const setTime = (m: number) =>
    mutate((d) => {
      const c = d.checkins.find((x) => x.date === dayKey());
      if (c) c.availableMin = m;
      else d.checkins.push({ date: dayKey(), energy: 'normal', availableMin: m, ts: Date.now() });
    });

  const newLine = async () => {
    if (!aiReady()) {
      setNonce((n) => n + 1);
      return;
    }
    setLineBusy(true);
    try {
      setAiLine((await withThinking(() => freshLine(aiLinePrompt(data, energy)))).trim());
    } catch {
      setNonce((n) => n + 1);
    } finally {
      setLineBusy(false);
    }
  };

  const shownLine = aiLine ?? line.text;
  const hasTasks = data.tasks.some((x) => x.status === 'todo');
  const doneToday = data.tasks.filter((x) => x.doneAt && dayKey(x.doneAt) === dayKey()).length;
  const subtitle = pose === 'sleep' ? t('today.sleepy') : pose === 'eat' ? t('today.meal') : null;

  return (
    <div className="stack xl">
      <section className="hello">
        <div>
          <p className="date">{dateLine}</p>
          <h1>
            {t(greet)}{data.profile.name ? `, ${data.profile.name}` : ''}
            {subtitle && <small>{subtitle}</small>}
          </h1>
        </div>
        <Rafiq pose={pose} size={68} />
      </section>

      {banner && <p className="card soft small">{banner}</p>}

      <form className="ask-bar" onSubmit={(e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem('ask') as HTMLInputElement).value.trim(); open({ kind: 'chat', text: v || undefined }); }}>
        <input id="ask" name="ask" className="input" placeholder={t('chat.bar')} autoComplete="off" />
        <button className="btn" type="submit">{t('chat.send')}</button>
      </form>

      <section className="stack" aria-label={t('today.energyQ')}>
        <p className="eyebrow">{t('today.energyQ')}</p>
        <div className="energy-scale" role="group" aria-label={t('today.energyQ')}>
          {ENERGIES.map(({ e, bars }) => (
            <button key={e} aria-pressed={checkin?.energy === e} onClick={() => setEnergy(e)}>
              <Battery bars={bars} scattered={e === 'scattered'} />
              {t('energy.' + e)}
            </button>
          ))}
        </div>
        <div className="time-row">
          <span>{t('today.timeQ')}</span>
          <div className="seg" role="group" aria-label={t('today.timeQ')}>
            {TIMES.map((m) => (
              <button key={m} aria-pressed={(checkin?.availableMin ?? 120) === m} onClick={() => setTime(m)}>
                {m >= 60 ? `${m / 60}h` : `${m}m`}
              </button>
            ))}
          </div>
        </div>
      </section>

      {rec ? (
        <section className="card hero pad-lg one-thing" aria-label={t('today.oneThing')}>
          <div className="label"><span>{t('today.oneThing')}</span><span>{t('space.' + rec.task.space)}</span></div>
          <div className="title">{rec.task.title}</div>
          {rec.step && <div className="step">{rec.step.title}</div>}
          {rec.task.reentry && <p className="small muted">{t('focus.reentryWas')}: {rec.task.reentry}</p>}
          {rec.why.length > 0 && <p className="why">{rec.why.map((w, i) => <span key={i}>{t(w.key, w.vars)}</span>)}</p>}
          <div className="row" style={{ marginTop: 4 }}>
            <button className="btn gold lg grow" onClick={() => open({ kind: 'just', taskId: rec.task.id })}><IPlay /> {t('today.justStart', { n: rec.minutes })}</button>
            <button className="btn ghost lg" onClick={() => postpone(rec.task.id)}>{t('today.notNow')}</button>
          </div>
        </section>
      ) : (
        <section className="card hero pad-lg stack lg">
          <div className="stack" style={{ gap: 6 }}>
            <p className="eyebrow">{t('today.oneThing')}</p>
            <h2 style={{ fontSize: 22 }}>{hasTasks ? t('today.allDone') : t('today.emptyTitle')}</h2>
            {!hasTasks && <p className="muted">{t('today.emptyBody')}</p>}
          </div>
          <div className="row">
            <button className="btn gold" onClick={() => open({ kind: 'dump' })}><IWand /> {t('today.brainDump')}</button>
            <button className="btn ghost" onClick={() => open({ kind: 'task' })}><IPlus /> {t('today.addTask')}</button>
          </div>
        </section>
      )}

      <section className="quote" aria-live="polite">
        <p dir={isArabicText(shownLine) ? 'rtl' : 'ltr'}>{lineBusy ? t('thinking') : shownLine}</p>
        <SpeakButton text={shownLine} label=" " />
        <button className="icon-btn" aria-label={t('next')} onClick={newLine} disabled={lineBusy}><IRefresh /></button>
      </section>

      <section className="metrics" aria-label={t('growth.week')}>
        <div><b>{momentum(data)}</b><span>{t('today.momentum')}</span></div>
        <div><b>{data.rewards.sparks}</b><span>{t('today.sparks')}</span></div>
        <div><b>{doneToday}</b><span>{t('growth.done')}</span></div>
      </section>

      <section className="stack">
        <div className="section-title">
          <h2>{t('today.plan')}</h2>
          <div className="row" style={{ gap: 4 }}>
            <button className="btn link" onClick={() => open({ kind: 'dump' })}>{t('today.brainDump')}</button>
            <button className="btn link" onClick={() => setOverwhelm(true)}>{t('today.overwhelmed')}</button>
          </div>
        </div>
        {plan.length ? (
          <div className="timeline">
            {plan.map((b, i) => (
              <div key={i} className={`tl ${b.kind}`}>
                <span className="t">{fmtClock(b.start)}</span>
                <span className="dot" aria-hidden="true" />
                <span className="grow" style={{ overflowWrap: 'anywhere' }}>{b.kind === 'break' ? t('plan.break', { n: b.minutes }) : b.title}</span>
                <span className="tiny muted num">{b.kind === 'focus' ? `${b.minutes} ${t('min')}` : b.kind === 'anchor' ? `${b.minutes} ${t('min')}` : ''}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">{t('today.planEmpty')}</p>
        )}
      </section>
    </div>
  );
}
