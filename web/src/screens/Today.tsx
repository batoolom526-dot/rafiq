import { useEffect, useMemo, useState } from 'react';
import { useApp, todayCheckin } from '../lib/store';
import { useT, useUI, useEnergy } from '../lib/ui';
import { buildPlan, earn, poseFor, recommend } from '../lib/engine';
import { motivationLine } from '../lib/motivation';
import { postpone } from '../lib/actions';
import { dayKey, fmtClock, isArabicText } from '../lib/util';
import type { Energy, SpaceId } from '../lib/types';
import { Rafiq } from '../components/Rafiq';
import { MicButton } from '../components/ui';
import { IPlay } from '../components/Icons';

/* Character-led home: Rafiq asks one thing at a time in a speech bubble. */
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

  const rec = useMemo(() => recommend(data, energy), [data, energy]);
  const plan = useMemo(() => buildPlan(data, energy, checkin?.availableMin ?? 120), [data, energy, checkin?.availableMin]);
  const line = useMemo(() => motivationLine(data, energy, 0), [data.memories.length, data.dialect, energy, data.profile.lang]);
  const away = Date.now() - data.prevOpen > 3 * 86400000;
  const pose = poseFor(data, { focusing: data.focus.phase === 'focus', thinking: thinking > 0, celebrating: Date.now() < celebrateUntil, energy, away });
  const name = data.profile.name;
  const h = new Date().getHours();
  const greet = t(h < 5 ? 'greet.night' : h < 12 ? 'greet.morning' : h < 17 ? 'greet.afternoon' : h < 22 ? 'greet.evening' : 'greet.night');
  const hasTasks = data.tasks.some((x) => x.status === 'todo');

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

  /* what Rafiq says, and the answers offered */
  let say: string;
  let sayLabel = '';
  let answers: JSX.Element;
  if (pose === 'sleep') {
    say = t('today.sleepy');
    answers = <button className="answer" onClick={() => open({ kind: 'chat' })}>{t('home.talk')}</button>;
  } else if (!checkin) {
    say = `${greet}${name ? `, ${name}` : ''}! ${t('home.howAreYou')}`;
    answers = (
      <>
        <div className="answers">
          <button className="answer" onClick={() => setEnergy('high')}>{t('home.ready')}</button>
          <button className="answer" onClick={() => setEnergy('normal')}>{t('home.okay')}</button>
          <button className="answer" onClick={() => setEnergy('low')}>{t('home.tired')}</button>
        </div>
        <div className="answer-links">
          <button onClick={() => setEnergy('scattered')}>{t('energy.scattered')}</button>
          <button onClick={() => setEnergy('overwhelmed')}>{t('energy.overwhelmed')}</button>
        </div>
      </>
    );
  } else if (rec) {
    sayLabel = rec.task.title;
    say = rec.step ? t('home.stepNow', { step: rec.step.title, n: rec.minutes }) : t('home.letsStartNoStep', { task: rec.task.title, n: rec.minutes });
    answers = (
      <>
        <div className="answers">
          <button className="answer primary" onClick={() => open({ kind: 'just', taskId: rec.task.id })}><IPlay /> {t('home.start', { n: rec.minutes })}</button>
          <button className="answer" onClick={() => postpone(rec.task.id)}>{t('today.notNow')}</button>
        </div>
        <div className="answer-links">
          <button onClick={() => open({ kind: 'chat', text: t('home.somethingElseMsg') })}>{t('home.somethingElse')}</button>
          <button onClick={() => setOverwhelm(true)}>{t('today.overwhelmed')}</button>
        </div>
      </>
    );
  } else {
    say = hasTasks ? t('today.allDone') : t('home.empty');
    answers = (
      <div className="answers">
        <button className="answer primary" onClick={() => open({ kind: 'dump' })}>{t('home.tellMe')}</button>
        <button className="answer" onClick={() => open({ kind: 'task' })}>{t('today.addTask')}</button>
      </div>
    );
  }
  const why = rec && checkin ? rec.why.map((w) => t(w.key, w.vars)).join(' · ') : '';

  return (
    <div className="stack xl">
      <section className="stage">
        <div className="stage-char"><Rafiq pose={pose} size={132} /></div>
        <div className="say" dir={isArabicText(say) ? 'rtl' : undefined}>
          {sayLabel && <p className="say-label">{sayLabel}</p>}
          <p className="say-text">{say}</p>
          {why && <p className="say-why">{why}</p>}
        </div>
        <div className="stage-answers">{answers}</div>
      </section>

      {banner && <p className="note-line">{banner}</p>}

      <form className="ask-bar" onSubmit={(e) => { e.preventDefault(); open({ kind: 'chat', text: ask.trim() || undefined }); setAsk(''); }}>
        <input id="ask" className="input" placeholder={t('chat.bar')} autoComplete="off" value={ask} onChange={(e) => setAsk(e.target.value)} />
        <MicButton onText={(s) => open({ kind: 'chat', text: s })} />
        <button className="btn" type="submit">{t('chat.send')}</button>
      </form>

      <section className="stack">
        <div className="section-title">
          <h2>{t('today.plan')}</h2>
          {checkin && (
            <div className="seg" role="group" aria-label={t('today.timeQ')}>
              {[60, 120, 240].map((m) => (
                <button key={m} aria-pressed={(checkin.availableMin ?? 120) === m} onClick={() => mutate((d) => { const c = d.checkins.find((x) => x.date === dayKey()); if (c) c.availableMin = m; })}>
                  {m / 60}h
                </button>
              ))}
            </div>
          )}
        </div>
        {plan.length ? (
          <div className="tblocks">
            {plan.map((b, i) => {
              const task = b.taskId ? data.tasks.find((x) => x.id === b.taskId) : undefined;
              const space: SpaceId | 'none' = task?.space ?? 'none';
              const newTask = b.kind === 'focus' && (i === 0 || plan[i - 1].taskId !== b.taskId);
              const stepTitle = task && b.title.startsWith(task.title + ' · ') ? b.title.slice(task.title.length + 3) : b.title;
              return (
                <div key={i} className={`tblock ${b.kind}`} data-space={b.kind === 'focus' ? space : undefined}>
                  <span className="tblock-time">{fmtClock(b.start)}</span>
                  <span className="tblock-title">
                    {newTask && task && stepTitle !== b.title && <span className="tblock-task">{task.title}</span>}
                    {b.kind === 'break' ? t('plan.break', { n: b.minutes }) : stepTitle}
                  </span>
                  {b.kind !== 'break' && <span className="tblock-len">{b.minutes} {t('min')}</span>}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted small">{t('today.planEmpty')}</p>
        )}
      </section>

      <p className="quiet-line" dir={isArabicText(line.text) ? 'rtl' : undefined}>{line.text}</p>
      <button className="btn link" style={{ justifySelf: 'start' }} onClick={() => setTab('plan')}>{t('home.seeAll')}</button>
    </div>
  );
}
