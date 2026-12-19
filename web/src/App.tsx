import { useEffect, useState } from 'react';
import { useApp } from './lib/store';
import { useT, useUI, tNow, type Tab } from './lib/ui';
import { reflow } from './lib/engine';
import { endBreak, finishFocus } from './lib/actions';
import { detectClaude } from './lib/ai';
import { startSync } from './lib/sync';
import { detectBackend, linkDesktop, useAccount } from './lib/api';
import { Auth } from './screens/Auth';
import { RafiqChat } from './components/RafiqChat';
import { Rafiq } from './components/Rafiq';
import { poseFor } from './lib/engine';
import { speak } from './lib/voice';
import { makeReportFor } from './lib/report';
import { monthKey } from './lib/util';
import { todayCheckin } from './lib/store';
import { Logo, LogoDefs } from './components/Logo';
import { IBook, IFriends, IList, IPlay, ISpark, ISprout, ISun, ITimer, IUser, IWindows, IChat } from './components/Icons';
import { TaskEditor } from './components/TaskEditor';
import { BrainDump, ExamPlanner, PostponeDetective } from './components/Modals';
import { JustStart } from './components/JustStart';
import { Overwhelm } from './components/Overwhelm';
import { Today } from './screens/Today';
import { Plan } from './screens/Plan';
import { Focus } from './screens/Focus';
import { Study } from './screens/Study';
import { Notes } from './screens/Notes';
import { Games } from './screens/Games';
import { Growth } from './screens/Growth';
import { You } from './screens/You';
import { Talk } from './screens/Talk';
import { Friends, acceptInviteLink } from './screens/Friends';
import { inDesktopApp, onWindows, downloadUrl } from './components/Desktop';
import { Onboarding } from './screens/Onboarding';

const NAV: { id: Tab; Icon: typeof ISun }[] = [
  { id: 'today', Icon: ISun }, { id: 'study', Icon: IBook }, { id: 'talk', Icon: IChat }, { id: 'me', Icon: IUser },
];
const SKIP_KEY = 'rafiq-skip-auth';
const skipped = () => {
  try {
    return localStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
};

/** Progress and settings live together under "Me" so the tab bar stays short. */
function Me() {
  const t = useT();
  const [view, setView] = useState<'progress' | 'settings'>('progress');
  return (
    <div className="stack xl">
      <div className="seg" role="tablist" style={{ alignSelf: 'start', justifySelf: 'start' }}>
        <button aria-pressed={view === 'progress'} onClick={() => setView('progress')}>{t('me.progress')}</button>
        <button aria-pressed={view === 'settings'} onClick={() => setView('settings')}>{t('me.settings')}</button>
      </div>
      {view === 'progress' ? <Growth /> : <You />}
    </div>
  );
}

/** Applies palette, light/dark and language direction to <html>. */
function useTheme() {
  const { palette, mode, lang } = useApp((s) => s.data.profile);
  useEffect(() => {
    const r = document.documentElement;
    r.setAttribute('data-palette', palette);
    r.setAttribute('data-mode', mode);
    r.setAttribute('lang', lang);
    r.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(r).getPropertyValue('--bg').trim() || '#3A4F41');
  }, [palette, mode, lang]);
}

/** Watches the focus timer on every screen, so sessions end on time wherever you are. */
function FocusWatcher() {
  const phase = useApp((s) => s.data.focus.phase);
  useEffect(() => {
    if (phase !== 'focus' && phase !== 'break') return;
    const id = setInterval(() => {
      const d = useApp.getState().data;
      const f = d.focus;
      if (Date.now() < f.endsAt) return;
      const energy = todayCheckin(d)?.energy ?? 'normal';
      if (f.phase === 'focus') {
        finishFocus(true, energy);
        if (document.visibilityState === 'visible') speak(tNow('focus.timeUp')).catch(() => {});
      } else if (f.phase === 'break') {
        endBreak(true);
        if (document.visibilityState === 'visible') speak(tNow('focus.breakUp')).catch(() => {});
      }
    }, 500);
    return () => clearInterval(id);
  }, [phase]);
  return null;
}

export default function App() {
  useTheme();
  const t = useT();
  const ready = useApp((s) => s.ready);
  const onboarded = useApp((s) => s.data.profile.onboarded);
  const sparks = useApp((s) => s.data.rewards.sparks);
  const focusPhase = useApp((s) => s.data.focus.phase);
  const { tab, setTab, modal, toasts, overwhelm, open } = useUI();
  const [banner, setBanner] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [skip, setSkip] = useState(skipped);
  const { user, health } = useAccount();
  // invite links: /app/?friend=CODE adds that friend once you're signed in
  useEffect(() => { if (checked) acceptInviteLink(useUI.getState().toast, tNow).then((done) => { if (done) setTab('friends'); }); }, [checked, user?.id]);

  useEffect(() => {
    if (!ready) return;
    detectClaude();
    detectBackend().finally(async () => {
      await linkDesktop();
      setChecked(true);
      startSync();
    });
    const d = useApp.getState().data;
    const moved = reflow();
    const away = Date.now() - d.prevOpen > 3 * 86400000;
    if (away && d.profile.onboarded) setBanner(tNow('today.welcomeBack') + (moved ? ' ' + tNow('today.carried', { n: moved }) : ''));
    else if (moved) setBanner(tNow('today.carried', { n: moved }));
    // monthly report: when a new month starts, last month's report is created automatically
    const prev = monthKey(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15));
    const hadActivity = d.sessions.some((s) => monthKey(s.start) === prev) || d.tasks.some((x) => x.doneAt && monthKey(x.doneAt) === prev);
    if (hadActivity && !d.reports.some((r) => r.month === prev)) {
      const r = makeReportFor(d, prev);
      useApp.getState().mutate((x) => {
        x.reports.push(r);
      });
    }
  }, [ready]);

  if (!ready) {
    return (
      <div className="onb"><LogoDefs /><Logo size={72} /></div>
    );
  }
  if (!checked) return (<div className="onb"><LogoDefs /><Logo size={72} /></div>);
  if (health && !user && !skip)
    return (<><LogoDefs /><Auth onSkip={() => { try { localStorage.setItem(SKIP_KEY, '1'); } catch {} setSkip(true); }} /></>);
  if (!onboarded) return (<><LogoDefs /><Onboarding /></>);

  const showFab = false;

  return (
    <div className="shell">
      <LogoDefs />
      <FocusWatcher />
      <header className="topbar">
        <div className="topbar-in">
          <button className="brand" onClick={() => setTab('today')} aria-label="Rafiq">
            <Logo size={34} />
            <span>Rafiq</span><span className="ar">رفيق</span>
          </button>
          <div className="row" style={{ gap: 8 }}>
            {(focusPhase === 'focus' || focusPhase === 'break' || focusPhase === 'paused') && tab !== 'focus' && (
              <button className="btn sm soft" onClick={() => setTab('focus')}><ITimer /> {t('focus.title')}</button>
            )}
            {!inDesktopApp() && onWindows() && (
              <a className="btn sm soft top-get" href={downloadUrl()} rel="noopener" title={t('desk.title')}><IWindows /> <span>{t('desk.getShort')}</span></a>
            )}
            <button className={'btn sm soft top-friends' + (tab === 'friends' ? ' on' : '')} onClick={() => setTab('friends')} aria-label={t('fr.title')} title={t('fr.title')}><IFriends /> <span>{t('fr.title')}</span></button>
            <button className="rafiq-btn" onClick={() => open({ kind: 'chat' })} aria-label={t('chat.title')} title={t('chat.title')}>
              <Rafiq pose={poseFor(useApp.getState().data, { focusing: focusPhase === 'focus', thinking: false, celebrating: false, away: false })} size={30} />
            </button>
            <button className="spark-pill num" onClick={() => setTab('growth')} aria-label={t('today.sparks')}><ISpark className="s" style={{ width: 14, height: 14 }} /> {sparks}</button>
          </div>
        </div>
      </header>

      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-in">
          {NAV.slice(0, 2).map(({ id, Icon }) => (
            <button key={id} className="tab" aria-current={tab === id || (id === 'study' && (tab === 'notes' || tab === 'games')) ? 'page' : undefined} onClick={() => setTab(id)}>
              <Icon /> <span>{t('nav.' + id)}</span>
            </button>
          ))}
          <button className="tab tab-desk" aria-current={tab === 'plan' ? 'page' : undefined} onClick={() => setTab('plan')}>
            <IList /> <span>{t('nav.plan')}</span>
          </button>
          <button className="tab tab-rafiq" onClick={() => open({ kind: 'chat' })} aria-label={t('chat.title')}>
            <span className="tab-rafiq-face"><Rafiq pose="wave" size={44} /></span>
            <span>{t('nav.rafiq')}</span>
          </button>
          {NAV.slice(2).map(({ id, Icon }) => (
            <button key={id} className="tab" aria-current={tab === id || (id === 'me' && (tab === 'growth' || tab === 'you')) ? 'page' : undefined} onClick={() => setTab(id)}>
              <Icon /> <span>{t('nav.' + id)}</span>
            </button>
          ))}
        </div>
      </nav>

      <main className="main" id="main">
        {tab === 'today' && <Today banner={banner} />}
        {tab === 'plan' && <Plan />}
        {tab === 'focus' && <Focus />}
        {tab === 'study' && <Study />}
        {tab === 'notes' && <Notes />}
        {tab === 'games' && <Games />}
        {tab === 'growth' && <Growth />}
        {tab === 'you' && <You />}
        {tab === 'me' && <Me />}
        {tab === 'friends' && <Friends />}
        {tab === 'talk' && <Talk />}
      </main>

      {showFab && (
        <button className="fab" onClick={() => open({ kind: 'just' })}><IPlay /> {t('just.title')}</button>
      )}

      {modal?.kind === 'task' && <TaskEditor taskId={modal.taskId} preset={modal.preset as any} />}
      {modal?.kind === 'dump' && <BrainDump />}
      {modal?.kind === 'exam' && <ExamPlanner />}
      {modal?.kind === 'postpone' && <PostponeDetective taskId={modal.taskId} />}
      {modal?.kind === 'just' && <JustStart taskId={modal.taskId} text={modal.text} />}
      {modal?.kind === 'chat' && <RafiqChat initial={modal.text} />}
      {overwhelm && <Overwhelm />}

      <div className="toasts" aria-live="polite">
        {toasts.slice(-2).map((x) => <div key={x.id} className="toast">{x.text}</div>)}
      </div>
    </div>
  );
}
