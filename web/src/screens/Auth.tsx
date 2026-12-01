import { useState } from 'react';
import { useApp } from '../lib/store';
import { useT } from '../lib/ui';
import { login, signup } from '../lib/api';
import { startSync } from '../lib/sync';
import { Logo } from '../components/Logo';
import { Rafiq } from '../components/Rafiq';
import { Field, Seg } from '../components/ui';

/* First screen on the website: create an account, log in, or try without one. */
export function Auth({ onSkip }: { onSkip: () => void }) {
  const t = useT();
  const lang = useApp((s) => s.data.profile.lang);
  const mutate = useApp((s) => s.mutate);
  const [mode, setMode] = useState<'start' | 'signup' | 'login'>('start');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        await signup(name.trim(), email.trim(), password);
        if (name.trim()) mutate((d) => { d.profile.name = name.trim(); });
      } else await login(email.trim(), password);
      await startSync();
    } catch (e2) {
      setErr((e2 as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-in">
        <div className="row between">
          <div className="brand"><Logo size={30} /><span>Rafiq</span><span className="ar">رفيق</span></div>
          <Seg value={lang} onChange={(v) => mutate((d) => { d.profile.lang = v; })} options={[{ v: 'en', l: 'EN' }, { v: 'ar', l: 'ع' }]} />
        </div>

        {mode === 'start' ? (
          <>
            <div className="auth-hero">
              {useApp.getState().data.character.source !== 'none' ? <Rafiq pose="wave" size={120} square /> : <div className="auth-mark"><Logo size={88} /></div>}
              <h1>{t('auth.title')}</h1>
              <p className="muted">{t('auth.sub')}</p>
            </div>
            <div className="stack">
              <button className="btn lg block" onClick={() => setMode('signup')}>{t('acct.signup')}</button>
              <button className="btn ghost lg block" onClick={() => setMode('login')}>{t('acct.login')}</button>
              <button className="btn link" onClick={onSkip}>{t('auth.skip')}</button>
            </div>
          </>
        ) : (
          <form className="stack lg" onSubmit={submit}>
            <div className="stack" style={{ gap: 6 }}>
              <h1>{mode === 'signup' ? t('acct.signup') : t('auth.welcomeBack')}</h1>
              <p className="muted">{t('acct.why')}</p>
            </div>
            {mode === 'signup' && <Field label={t('acct.name')}><input id="auth-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus /></Field>}
            <Field label={t('acct.email')}><input id="auth-email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus={mode === 'login'} /></Field>
            <Field label={t('acct.password')}><input id="auth-password" className="input" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></Field>
            {err && <p className="small" style={{ color: 'var(--danger)' }}>{err}</p>}
            <button className="btn lg block" type="submit" disabled={busy}>{busy ? t('thinking') : mode === 'signup' ? t('acct.signup') : t('acct.login')}</button>
            <div className="row between">
              <button type="button" className="btn link" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setErr(''); }}>{mode === 'signup' ? t('acct.switchToLogin') : t('acct.switchToSignup')}</button>
              <button type="button" className="btn link" onClick={() => setMode('start')}>{t('back')}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
