/* Rafiq for Windows: one download with this app and the little pixel Rafiq who lives on your
   desktop. Outside the Windows app this card offers the download; inside it, it controls her. */
import { useEffect, useState } from 'react';
import { useT, useUI } from '../lib/ui';
import { useApp } from '../lib/store';
import { desk, type DeskState } from '../lib/api';
import { Rafiq } from './Rafiq';
import { IWindows, IX } from './Icons';

export const DESKTOP_VERSION = '0.8.0';
export const DESKTOP_URL = `https://github.com/batoolom526-dot/rafiq/releases/download/desktop-latest/Rafiq.Setup.${DESKTOP_VERSION}.exe`;
/** Set this to the Microsoft Store link (apps.microsoft.com/detail/…) once the listing is live. */
export const STORE_URL = '';

export const inDesktopApp = () => !!desk();
export const onWindows = () => typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent) && !/Mobile|Phone/i.test(navigator.userAgent);
export const downloadUrl = () => STORE_URL || DESKTOP_URL;

export function DesktopCard() {
  const t = useT();
  const d = desk();
  const [st, setSt] = useState<DeskState | null>(null);
  useEffect(() => { d?.getState().then(setSt).catch(() => {}); }, []);

  if (d && st)
    return (
      <section className="card stack lg desk-card">
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          <Rafiq pose="wave" size={64} />
          <div className="stack" style={{ gap: 2 }}>
            <h2>{t('desk.inTitle', { n: st.name })}</h2>
            <p className="muted small">{t('desk.inBody')}</p>
          </div>
        </div>
        <label className="toggle"><span>{t('desk.show', { n: st.name })}</span><input type="checkbox" className="switch" checked={st.visible} onChange={(e) => { d.set({ visible: e.target.checked }); setSt({ ...st, visible: e.target.checked }); }} /></label>
        <label className="toggle"><span>{t('desk.stay')}</span><input type="checkbox" className="switch" checked={st.movement === 'stay'} onChange={(e) => { const movement = e.target.checked ? 'stay' : 'walk'; d.set({ movement }); setSt({ ...st, movement }); }} /></label>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={() => d.openPanel('look')}>{t('desk.settings')}</button>
          <button className="btn sm ghost" onClick={() => d.openPanel('snacks')}>{t('desk.snacks')}</button>
          <button className="btn sm ghost" onClick={() => d.openPanel('buddies')}>{t('desk.buddies')}</button>
        </div>
      </section>
    );

  return (
    <section className="card stack lg desk-card">
      <div className="desk-hero">
        <div className="desk-stage" aria-hidden="true"><Rafiq pose="wave" size={88} /><span className="desk-taskbar" /></div>
        <div className="stack" style={{ gap: 6 }}>
          <h2>{t('desk.title')}</h2>
          <p className="muted">{t('desk.body')}</p>
        </div>
      </div>
      <ul className="desk-points small">
        <li>{t('desk.p1')}</li><li>{t('desk.p2')}</li><li>{t('desk.p3')}</li><li>{t('desk.p4')}</li>
      </ul>
      <div className="row" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <a className="btn" href={downloadUrl()} rel="noopener"><IWindows /> {STORE_URL ? t('desk.store') : t('desk.get')}</a>
        <span className="muted small">{t('desk.req', { v: DESKTOP_VERSION })}</span>
      </div>
      {!STORE_URL && <p className="muted small">{t('desk.note')}</p>}
    </section>
  );
}

/** A small one-time invitation on Today for people on a Windows computer. */
export function DesktopBanner() {
  const t = useT();
  const setTab = useUI((s) => s.setTab);
  const name = useApp((s) => s.data.profile.name);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('rafiq-desk-banner') === 'off'; } catch { return false; } });
  if (hidden || inDesktopApp() || !onWindows()) return null;
  const close = () => { try { localStorage.setItem('rafiq-desk-banner', 'off'); } catch {} setHidden(true); };
  return (
    <section className="card soft row desk-banner" style={{ alignItems: 'center', gap: 14 }}>
      <Rafiq pose="wave" size={48} />
      <div className="stack" style={{ gap: 2 }}>
        <strong>{t('desk.bannerTitle')}</strong>
        <span className="muted small">{t('desk.bannerBody', { n: name || '' })}</span>
      </div>
      <a className="btn sm" href={downloadUrl()} rel="noopener"><IWindows /> {t('desk.getShort')}</a>
      <button className="btn sm ghost" onClick={() => setTab('friends')}>{t('desk.more')}</button>
      <button className="icon-btn" onClick={close} aria-label={t('close')}><IX /></button>
    </section>
  );
}
