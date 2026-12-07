/* Friends: your friend code and invite link, requests, and sending your Rafiq to visit.
   Visits show up on your friend's desktop Rafiq, and they always choose "Let in" or "Not now". */
import { useEffect, useState } from 'react';
import { useT, useUI } from '../lib/ui';
import { api, useAccount } from '../lib/api';
import { pull } from '../lib/sync';
import { DesktopCard } from '../components/Desktop';
import { ICopy, IX } from '../components/Icons';

interface Friend { id: string; name: string; companion: string; status: 'online' | 'focus' | 'sleep' | 'away' | 'closed' | 'offline'; visitedToday: number }
interface FriendsData { code: string; cost: number; gift: number; visitsLeft: number; friends: Friend[]; incoming: { id: string; name: string }[]; outgoing: { id: string; name: string }[] }

export const inviteLink = (code: string) => `${location.origin}/app/?friend=${encodeURIComponent(code)}`;

export function Friends() {
  const t = useT();
  const toast = useUI((s) => s.toast);
  const setTab = useUI((s) => s.setTab);
  const { user, health } = useAccount();
  const [data, setData] = useState<FriendsData | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [reporting, setReporting] = useState<{ id: string; name: string } | null>(null);
  const [reason, setReason] = useState('inappropriate');
  const [note, setNote] = useState('');

  const load = () => api<FriendsData>('friends').then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => {
    if (!user) return;
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [user?.id]);

  const run = async (key: string, f: () => Promise<unknown>, ok?: string) => {
    setBusy(key); setErr('');
    try { await f(); if (ok) toast(ok); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  };
  const copy = async (text: string, ok: string) => { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast(text); } };
  const share = async () => {
    if (!data) return;
    const link = inviteLink(data.code);
    const text = t('fr.shareText', { code: data.code });
    if (navigator.share) { try { await navigator.share({ title: 'Rafiq', text, url: link }); return; } catch {} }
    copy(`${text} ${link}`, t('fr.linkCopied'));
  };

  if (!health || !user)
    return (
      <div className="stack xl">
        <header className="stack" style={{ gap: 4 }}><h1>{t('fr.title')}</h1><p className="muted">{t('fr.sub')}</p></header>
        <section className="card stack lg">
          <p>{health ? t('fr.signIn') : t('fr.noServer')}</p>
          {health && <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setTab('me')}>{t('fr.goSignIn')}</button>}
        </section>
        <DesktopCard />
      </div>
    );

  const STATUS: Record<Friend['status'], string> = { online: t('fr.st.online'), focus: t('fr.st.focus'), sleep: t('fr.st.sleep'), away: t('fr.st.away'), closed: t('fr.st.closed'), offline: t('fr.st.offline') };

  return (
    <div className="stack xl">
      <header className="stack" style={{ gap: 4 }}><h1>{t('fr.title')}</h1><p className="muted">{t('fr.sub')}</p></header>

      <section className="card stack lg">
        <h2>{t('fr.yourCode')}</h2>
        <p className="muted small">{t('fr.codeHelp')}</p>
        <div className="fr-code-row">
          <code className="fr-code" aria-label={t('fr.yourCode')}>{data ? data.code : '·······'}</code>
          <button className="btn sm ghost" disabled={!data} onClick={() => data && copy(data.code, t('fr.codeCopied'))}><ICopy /> {t('fr.copy')}</button>
          <button className="btn sm" disabled={!data} onClick={share}>{t('fr.invite')}</button>
        </div>
      </section>

      <section className="card stack lg">
        <h2>{t('fr.add')}</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); const c = code.trim(); if (c) run('add', () => api('friends/add', { method: 'POST', body: JSON.stringify({ code: c }) }), t('fr.sent')).then(() => setCode('')); }}>
          <input id="friend-code" className="input fr-input" maxLength={9} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t('fr.codePh')} autoComplete="off" />
          <button className="btn" type="submit" disabled={busy === 'add'}>{t('fr.addBtn')}</button>
        </form>
        {err && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</p>}
        {data && data.incoming.length > 0 && (
          <div className="stack">
            <h3>{t('fr.requests')}</h3>
            {data.incoming.map((r) => (
              <div key={r.id} className="fr-row">
                <span className="fr-avatar" aria-hidden="true">{r.name.slice(0, 1).toUpperCase()}</span>
                <span className="fr-name">{t('fr.wants', { n: r.name })}</span>
                <button className="btn sm" disabled={!!busy} onClick={() => run('acc' + r.id, () => api('friends/accept', { method: 'POST', body: JSON.stringify({ id: r.id }) }), t('fr.nowFriends', { n: r.name }))}>{t('fr.accept')}</button>
                <button className="btn sm ghost" disabled={!!busy} onClick={() => run('dec' + r.id, () => api('friends/decline', { method: 'POST', body: JSON.stringify({ id: r.id }) }))}>{t('fr.decline')}</button>
                <button className="fr-report" onClick={() => setReporting({ id: r.id, name: r.name })}>{t('rep.btn')}</button>
              </div>
            ))}
          </div>
        )}
        {data && data.outgoing.length > 0 && <p className="muted small">{t('fr.waiting', { n: data.outgoing.map((o) => o.name).join(', ') })}</p>}
      </section>

      <section className="card stack lg">
        <div className="row between" style={{ alignItems: 'baseline' }}>
          <h2>{t('fr.list')}</h2>
          {data && <span className="muted small">{t('fr.left', { n: data.visitsLeft })}</span>}
        </div>
        {data && data.friends.length === 0 && <p className="muted">{t('fr.none')}</p>}
        {data && data.friends.length > 0 && (
          <>
            <input id="visit-msg" className="input" maxLength={80} dir="auto" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t('fr.msgPh')} />
            <div className="stack">
              {data.friends.map((f) => {
                const canVisit = f.status === 'online' && data.visitsLeft > 0 && f.visitedToday === 0;
                return (
                  <div key={f.id} className="fr-row">
                    <span className="fr-avatar" aria-hidden="true">{f.name.slice(0, 1).toUpperCase()}</span>
                    <span className="fr-name"><b>{f.name}</b><small className="muted"><i className={'fr-dot ' + f.status} /> {STATUS[f.status]} · {f.companion}</small></span>
                    <button className="btn sm" disabled={!canVisit || !!busy} title={canVisit ? '' : t('fr.cantVisit')}
                      onClick={() => run('v' + f.id, async () => { await api('visits', { method: 'POST', body: JSON.stringify({ to: f.id, message: msg.trim() }) }); setMsg(''); await pull(); }, t('fr.visitSent', { n: f.name }))}>
                      {f.visitedToday ? t('fr.visited') : t('fr.visit')}
                    </button>
                    <button className="icon-btn" aria-label={t('fr.remove', { n: f.name })} title={t('fr.remove', { n: f.name })}
                      onClick={() => { if (confirm(t('fr.removeQ', { n: f.name }))) run('rm' + f.id, () => api('friends/' + encodeURIComponent(f.id), { method: 'DELETE' })); }}><IX /></button>
                    <button className="fr-report" onClick={() => setReporting({ id: f.id, name: f.name })}>{t('rep.btn')}</button>
                  </div>
                );
              })}
            </div>
            <p className="muted small">{t('fr.rule', { c: data.cost, g: data.gift })}</p>
          </>
        )}
      </section>

      {reporting && (
        <section className="card stack fr-report-card" role="dialog" aria-labelledby="rep-title">
          <h2 id="rep-title">{t('rep.title', { n: reporting.name })}</h2>
          <p className="muted small">{t('rep.what')}</p>
          <div className="stack" style={{ gap: 6 }}>
            {['inappropriate', 'bullying', 'spam', 'other'].map((r) => (
              <label key={r} className="row" style={{ gap: 8 }}><input type="radio" name="rep-reason" checked={reason === r} onChange={() => setReason(r)} /> {t('rep.r.' + r)}</label>
            ))}
          </div>
          <textarea className="input" rows={2} maxLength={300} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('rep.notePh')} />
          <div className="row" style={{ gap: 8 }}>
            <button className="btn danger" disabled={!!busy} onClick={() => run('rep', async () => {
              await api('friends/report', { method: 'POST', body: JSON.stringify({ id: reporting.id, reason, note: note.trim() }) });
              setReporting(null); setNote(''); setReason('inappropriate');
            }, t('rep.done', { n: reporting.name }))}>{t('rep.send')}</button>
            <button className="btn ghost" onClick={() => setReporting(null)}>{t('rep.cancel')}</button>
          </div>
        </section>
      )}

      <DesktopCard />
    </div>
  );
}

/** Opening an invite link (…/app/?friend=CODE) adds that friend once you're signed in. */
export async function acceptInviteLink(toast: (s: string) => void, tr: (k: string, v?: Record<string, string | number>) => string) {
  const KEY = 'rafiq-pending-friend';
  try {
    const q = new URLSearchParams(location.search).get('friend');
    if (q) {
      localStorage.setItem(KEY, q.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7));
      history.replaceState(null, '', location.pathname + '#friends');
    }
    const code = localStorage.getItem(KEY);
    if (!code || !useAccount.getState().user) return false;
    localStorage.removeItem(KEY);
    await api('friends/add', { method: 'POST', body: JSON.stringify({ code }) });
    toast(tr('fr.sent'));
  } catch (e) { toast((e as Error).message); }
  return true;
}
