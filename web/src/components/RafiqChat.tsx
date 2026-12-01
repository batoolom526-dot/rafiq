import { useEffect, useRef, useState } from 'react';
import { Modal, MicButton, SpeakButton } from './ui';
import { Rafiq } from './Rafiq';
import { useT, useUI, withThinking } from '../lib/ui';
import { runAgent, executeActions } from '../lib/agent';
import { aiErrorKey, aiReady } from '../lib/ai';
import { isArabicText } from '../lib/util';

interface Msg { role: 'user' | 'assistant'; content: string; notes?: string[] }

/* Kept in memory for the session only: short history = fewer tokens per message. */
let memory: Msg[] = [];

export function RafiqChat({ initial }: { initial?: string }) {
  const t = useT();
  const close = useUI((s) => s.close);
  const thinking = useUI((s) => s.thinking);
  const [msgs, setMsgs] = useState<Msg[]>(memory);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    memory = msgs;
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, busy]);
  useEffect(() => {
    if (initial) send(initial);
  }, []);

  const send = async (raw?: string) => {
    const m = (raw ?? text).trim();
    if (!m || busy) return;
    setText('');
    setErr('');
    const history = msgs.map(({ role, content }) => ({ role, content }));
    setMsgs((x) => [...x, { role: 'user', content: m }]);
    setBusy(true);
    try {
      const r = await withThinking(() => runAgent(m, history));
      const notes = executeActions(r.actions);
      setMsgs((x) => [...x, { role: 'assistant', content: r.text || (notes.length ? t('done') : '…'), notes }]);
    } catch (e) {
      setErr(t(aiErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('chat.title')} onClose={close}>
      <div className="stack lg">
        {!aiReady() && <p className="card soft small">{t('chat.needAi')}</p>}
        <div className="chat-log" aria-live="polite">
          {msgs.length === 0 && (
            <div className="row nowrap" style={{ alignItems: 'flex-start' }}>
              <Rafiq pose="wave" size={44} />
              <div className="stack" style={{ gap: 6 }}>
                <p>{t('chat.hello')}</p>
                <div className="chips">
                  {['chat.ex1', 'chat.ex2', 'chat.ex3'].map((k) => (
                    <button key={k} className="chip" onClick={() => send(t(k))} disabled={!aiReady()}>{t(k)}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`bubble ${m.role}`} dir={isArabicText(m.content) ? 'rtl' : 'ltr'}>
              {m.content}
              {m.notes && m.notes.length > 0 && <div className="tiny" style={{ marginTop: 6, opacity: 0.75 }}>{m.notes.join('  ')}</div>}
              {m.role === 'assistant' && i === msgs.length - 1 && <div style={{ marginTop: 6 }}><SpeakButton text={m.content} /></div>}
            </div>
          ))}
          {busy && <div className="bubble assistant muted">{thinking ? t('thinking') : '…'}</div>}
          <div ref={end} />
        </div>
        {err && <p className="small" style={{ color: 'var(--warn)' }}>{err}</p>}
        <div className="stack" style={{ gap: 8 }}>
          <textarea id="chat-input" className="textarea" style={{ minHeight: 64 }} placeholder={t('chat.ph')} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <div className="row between">
            <MicButton onText={(s) => send(s)} />
            <button className="btn" onClick={() => send()} disabled={busy || !text.trim() || !aiReady()}>{t('chat.send')}</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
