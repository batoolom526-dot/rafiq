import { IChat, IList, ITimer } from '../components/Icons';
import { DesktopBanner } from '../components/Desktop';
import { useEffect, useMemo, useState } from 'react';
import { useApp, todayCheckin } from '../lib/store';
import { useT, useUI, useEnergy } from '../lib/ui';
import { buildPlan, earn, poseFor, recommend } from '../lib/engine';
import { motivationLine } from '../lib/motivation';
import { postpone } from '../lib/actions';
import { dayKey, daysUntil, fmtClock, isArabicText } from '../lib/util';
import type { Energy } from '../lib/types';
import { Rafiq } from '../components/Rafiq';
import { MicButton } from '../components/ui';
import { NextStep } from '../components/NextStep';

/* Today, as a page in a journal: the date, a greeting, what Rafiq says,
   the one thing to do, and the day as a written agenda. */
export function Today({ banner }: { banner: string | null }) {
  const t = useT();
  const data = useApp((s) => s.data);
  const mutate = useApp((s) => s.mutate);
  const { open, setOverwhelm, setTab, thinking, celebrateUntil, toast } = useUI();
  const energy = useEnergy();
  const checkin = todayCheckin(data);
  const [ask, setAsk] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const lang = data.profile.lang;
  const rec = useMemo(() => recommend(data, energy), [data, energy]);
  const plan = useMemo(() => buildPlan(data, energy, checkin?.availableMin ?? 120), [data, energy, checkin?.availableMin]);
  const line = useMemo(() => motivationLine(data, energy, 0), [data.memories.length, data.dialect, energy, lang]);
  const away = Date.now() - data.prevOpen > 3 * 86400000;
  const pose = poseFor(data, { focusing: data.focus.phase === 'focus', thinking: thinking > 0, celebrating: Date.now() < celebrateUntil, energy, away });
  const h = new Date().getHours();
  const greet = t(h < 5 ? 'greet.night' : h < 12 ? 'greet.morning' : h < 17 ? 'greet.afternoon' : h < 22 ? 'greet.evening' : 'greet.night');
  const name = data.profile.name;
  const hasTasks = data.tasks.some((x) => x.status === 'todo');
  const openCount = data.tasks.filter((x) => x.status === 'todo').length;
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

  // what Rafiq says
  let say: string;
  if (pose === 'sleep') say = t('today.sleepy');
  else if (!checkin) say = t('home.howAreYou');
  else if (rec) say = rec.step ? t('home.stepNow', { step: rec.step.title, n: rec.minutes }) : t('home.letsStartNoStep', { task: rec.task.title, n: rec.minutes });
  else say = hasTasks ? t('today.allDone') : t('home.empty');

  const dueText = (due?: string) => {
    if (!due) return '';
    const n = daysUntil(due);
    return n < 0 ? t('why.late').split(',')[0] : n === 0 ? t('why.dueToday') : n === 1 ? t('why.dueTomorrow') : t('why.dueIn', { n });
  };

  return (
    <div className="stack xl">
      <header>
        <p className="today-date">{dateLine}</p>
        <h1 className="today-hello">{greet}{name ? `${lang === 'ar' ? '، ' : ', '}${name}` : ''}{lang === 'ar' ? '' : '.'}</h1>
      </header>

      <NextStep />

      <nav className="quick-row" aria-label={t('nav.plan')}>
        <button className="btn ghost sm" id="go-plan" onClick={() => setTab('plan')}><IList /> {t('nav.plan')}{openCount ? ` · ${openCount}` : ''}</button>
        <button className="btn ghost sm" onClick={() => setTab('focus')}><ITimer /> {t('focus.title')}</button>
        <button className="btn ghost sm" onClick={() => setTab('talk')}><IChat /> {t('nav.talk')}</button>
      </nav>

      <DesktopBanner />

      <section className="duo">
        <Rafiq pose={pose} size={92} square />
        <p className="say" dir={isArabicText(say) ? 'rtl' : undefined}>{say}</p>
      </section>

      {banner && <p className="note-line">{banner}</p>}

      {!checkin && pose !== 'sleep' && (
        <section className="stack">
          <div className="feel">
            <button className="chip" onClick={() => setEnergy('high')}>{t('home.ready')}</button>
            <button className="chip" onClick={() => setEnergy('normal')}>{t('home.okay')}</button>
            <button className="chip" onClick={() => setEnergy('low')}>{t('home.tired')}</button>
          </div>
          <div className="links">
            <button onClick={() => setEnergy('scattered')}>{t('energy.scattered')}</button>
            <button onClick={() => setEnergy('overwhelmed')}>{t('energy.overwhelmed')}</button>
          </div>
        </section>
      )}

      {checkin && rec && (
        <section className="focus-task" aria-label={t('today.oneThing')}>
          <p className="meta">{t('space.' + rec.task.space)}{rec.task.due ? ` · ${dueText(rec.task.due)}` : ''}</p>
          <h2 className="title">{rec.task.title}</h2>
          {rec.why.length > 0 && <p className="why">{rec.why.map((w) => t(w.key, w.vars)).join(' · ')}</p>}
          <div className="actions">
            <button className="btn" onClick={() => open({ kind: 'just', taskId: rec.task.id })}>{t('home.start', { n: rec.minutes })}</button>
            <button className="btn link" onClick={() => postpone(rec.task.id)}>{t('today.notNow')}</button>
            <button className="btn link" onClick={() => open({ kind: 'chat', text: t('home.somethingElseMsg') })}>{t('home.somethingElse')}</button>
          </div>
        </section>
      )}

      {checkin && !rec && (
        <section className="focus-task">
          <div className="actions">
            <button className="btn" onClick={() => open({ kind: 'dump' })}>{t('home.tellMe')}</button>
            <button className="btn link" onClick={() => open({ kind: 'task' })}>{t('today.addTask')}</button>
          </div>
        </section>
      )}

      <form className="ask-bar" onSubmit={(e) => { e.preventDefault(); open({ kind: 'chat', text: ask.trim() || undefined }); setAsk(''); }}>
        <input id="ask" className="input" placeholder={t('chat.bar')} autoComplete="off" value={ask} onChange={(e) => setAsk(e.target.value)} />
        <MicButton onText={(s) => open({ kind: 'chat', text: s })} />
        <button className="btn" type="submit">{t('chat.send')}</button>
      </form>

      {hasTasks && <section className="stack">
        <div className="section-title">
          <h2>{t('today.plan')}</h2>
          {checkin && (
            <div className="seg" role="group" aria-label={t('today.timeQ')}>
              {[60, 120, 240].map((m) => (
                <button key={m} aria-pressed={(checkin.availableMin ?? 120) === m} onClick={() => mutate((d) => { const c = d.checkins.find((x) => x.date === dayKey()); if (c) c.availableMin = m; })}>{m / 60}h</button>
              ))}
            </div>
          )}
        </div>
        {plan.length ? (
          <div className="agenda">
            {plan.map((b, i) => {
              const task = b.taskId ? data.tasks.find((x) => x.id === b.taskId) : undefined;
              const first = b.kind === 'focus' && (i === 0 || plan[i - 1].taskId !== b.taskId);
              const stepTitle = task && b.title.startsWith(task.title + ' · ') ? b.title.slice(task.title.length + 3) : b.title;
              return (
                <div key={i} className={`agenda-row ${b.kind}`}>
                  <span className="when">{fmtClock(b.start)}</span>
                  <span className="what">
                    <i className={`dot ${b.kind !== 'focus' ? b.kind : ''}`} data-space={task?.space} />
                    <span>
                      {first && task && stepTitle !== b.title && <small>{task.title}</small>}
                      {b.kind === 'break' ? t('plan.break', { n: b.minutes }) : stepTitle}
                    </span>
                  </span>
                  <span className="len">{b.kind !== 'break' ? `${b.minutes} ${t('min')}` : ''}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted">{t('today.planEmpty')}</p>
        )}
        <button className="btn link" style={{ justifySelf: 'start' }} onClick={() => setTab('plan')}>{t('home.seeAll')}</button>
      </section>}

      <p className="quiet-line" dir={isArabicText(line.text) ? 'rtl' : undefined}>{line.text}</p>
    </div>
  );
}
