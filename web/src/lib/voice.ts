/* Voice out (read aloud) and voice in (dictation).
 * Inside Claude: Claude voices + dictation capabilities.
 * Elsewhere: the browser's built-in speechSynthesis / SpeechRecognition (free). */
import { cap } from './platform';
import { useApp } from './store';
import { isArabicText } from './util';
import { api, backend, loggedIn, token } from './api';

type Listener = (speaking: boolean) => void;
const listeners = new Set<Listener>();
let speakingNow = false;
const setSpeaking = (v: boolean) => {
  speakingNow = v;
  listeners.forEach((l) => l(v));
};
export const onSpeaking = (l: Listener) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const isSpeaking = () => speakingNow;

let ttsHooked = false;

const chunk = (text: string, size = 1800) => {
  const parts: string[] = [];
  const sentences = text.replace(/\s+/g, ' ').match(/[^.!?؟。\n]+[.!?؟。]?\s*/g) || [text];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length > size && cur) {
      parts.push(cur);
      cur = '';
    }
    cur += s;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
};

export async function speak(text: string) {
  const clean = text.replace(/[#*_`>\[\]]/g, '').trim();
  if (!clean) return;
  const s = useApp.getState().data.settings;
  const lang = isArabicText(clean) ? 'ar' : 'en';
  const tts = await cap<any>('tts');
  if (tts) {
    if (!ttsHooked) {
      ttsHooked = true;
      tts.onState(({ state }: { state: string }) => setSpeaking(state === 'speaking' || state === 'starting'));
    }
    try {
      setSpeaking(true);
      const lines = chunk(clean).map((t) => ({ text: t, voice: s.voice, language: lang, rate: s.voiceRate }));
      await tts.speak(lines);
      return;
    } catch (e: any) {
      if (e?.code === 'stopped' || e?.code === 'busy') return;
      // fall through to the browser voice
    }
  }
  if (loggedIn() && backend()?.voice) {
    try {
      await speakServer(clean, s.voiceRate);
      return;
    } catch {
      // quota or network: fall back to the browser voice below
    }
  }
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const parts = chunk(clean, 220);
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    if (voice) u.voice = voice;
    u.rate = s.voiceRate;
    if (i === 0) u.onstart = () => setSpeaking(true);
    if (i === parts.length - 1) {
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
    }
    window.speechSynthesis.speak(u);
  });
}

/* ElevenLabs through /api/tts, played chunk by chunk. */
let audio: HTMLAudioElement | null = null;
let serverRun = 0;
async function speakServer(text: string, rate: number) {
  const run = ++serverRun;
  const parts = chunk(text, 1400);
  setSpeaking(true);
  try {
    for (const part of parts) {
      if (run !== serverRun) return;
      const res: Response = await api('tts', { method: 'POST', body: JSON.stringify({ text: part, rate }) });
      const url = URL.createObjectURL(await res.blob());
      await new Promise<void>((resolve, reject) => {
        audio = new Audio(url);
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('audio'));
        audio.play().catch(reject);
      }).finally(() => URL.revokeObjectURL(url));
    }
  } finally {
    if (run === serverRun) setSpeaking(false);
  }
}

export async function stopSpeaking() {
  serverRun++;
  try {
    audio?.pause();
  } catch {}
  const tts = await cap<any>('tts');
  try {
    await tts?.stop();
  } catch {}
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  setSpeaking(false);
}

/* ---------- dictation ---------- */

export interface Dictation {
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

/** Returns null when no speech input is available on this device. */
export async function createDictation(
  onText: (finalText: string) => void,
  onPartial: (t: string) => void,
  onState: (listening: boolean) => void,
): Promise<Dictation | null> {
  const d = await cap<any>('dictation');
  if (d) {
    d.onFinal(({ text }: { text: string }) => onText(text));
    d.onPartial(({ text }: { text: string }) => onPartial(text));
    d.onState(({ state }: { state: string }) => onState(state === 'listening' || state === 'starting'));
    return {
      start: () => d.start().catch(() => onState(false)),
      stop: () => d.stop().catch(() => {}),
    };
  }
  if (loggedIn() && backend()?.voice && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices) {
    return serverDictation(onText, onState);
  }
  const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) return null;
  let rec: any = null;
  return {
    start: async () => {
      rec = new SR();
      rec.lang = useApp.getState().data.profile.lang === 'ar' ? 'ar-SA' : 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) onText(r[0].transcript);
          else interim += r[0].transcript;
        }
        onPartial(interim);
      };
      rec.onend = () => onState(false);
      rec.onerror = () => onState(false);
      try {
        rec.start();
        onState(true);
      } catch {
        onState(false);
      }
    },
    stop: async () => {
      try {
        rec?.stop();
      } catch {}
    },
  };
}

/* ElevenLabs speech-to-text: record, then transcribe on stop (handles Arabic dialects well). */
function serverDictation(onText: (t: string) => void, onState: (l: boolean) => void): Dictation {
  let rec: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  const chunks: Blob[] = [];
  return {
    start: async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        onState(false);
        return;
      }
      chunks.length = 0;
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream?.getTracks().forEach((t) => t.stop());
        onState(false);
        if (!chunks.length || !token()) return;
        const fd = new FormData();
        fd.append('audio', new Blob(chunks, { type: rec?.mimeType || 'audio/webm' }), 'speech.webm');
        try {
          const r = await api<{ text: string }>('stt', { method: 'POST', body: fd });
          if (r.text) onText(r.text);
        } catch {}
      };
      rec.start();
      onState(true);
      setTimeout(() => rec?.state === 'recording' && rec.stop(), 60000);
    },
    stop: async () => {
      if (rec?.state === 'recording') rec.stop();
    },
  };
}
