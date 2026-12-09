import { HttpError } from './db.js';

/* ElevenLabs over its REST API. The key never leaves the server. */
const BASE = 'https://api.elevenlabs.io/v1';
const key = () => {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) throw new HttpError(503, 'Voice is not configured yet (ELEVENLABS_API_KEY missing).');
  return k;
};

export const ttsConfigured = () => !!process.env.ELEVENLABS_API_KEY;

/** Text -> mp3. Multilingual model, so the same voice speaks Arabic and English. */
export async function tts(body: any): Promise<Response> {
  const text = String(body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
  if (!text) throw new HttpError(400, 'Nothing to say.');
  const voice = /^[A-Za-z0-9]{10,40}$/.test(String(body?.voice || '')) ? body.voice : process.env.ELEVENLABS_VOICE_ID;
  if (!voice) throw new HttpError(503, 'Voice is not configured yet (ELEVENLABS_VOICE_ID missing).');
  const res = await fetch(`${BASE}/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      model_id: process.env.ELEVENLABS_TTS_MODEL || 'eleven_flash_v2_5',
      voice_settings: { stability: 0.45, similarity_boost: 0.8, speed: Math.min(1.2, Math.max(0.7, Number(body?.rate) || 1)) },
    }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 400); // ElevenLabs' own reason (never contains the key)
    console.error(`[tts] voice ${voice} HTTP ${res.status}: ${detail}`);
    if (/quota_exceeded/i.test(detail) || res.status === 429) throw new HttpError(429, 'Voice quota reached for now.');
    if (/payment_required|paid_plan|subscription|library voice/i.test(detail) || res.status === 402) throw new HttpError(503, 'This voice needs a paid ElevenLabs plan.');
    if (res.status === 401) throw new HttpError(503, /invalid_api_key|api key/i.test(detail) ? 'ElevenLabs key is invalid.' : 'ElevenLabs refused this request.');
  }
  if (!res.ok || !res.body) throw new HttpError(502, 'Voice service is unavailable.');
  return new Response(res.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
}

/** Audio blob -> text (auto language detection, Arabic dialects included). */
export async function stt(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('audio');
  if (!file || typeof file === 'string') throw new HttpError(400, 'No audio received.');
  if (file.size > 10 * 1024 * 1024) throw new HttpError(413, 'Recording is too long.');
  const out = new FormData();
  out.append('model_id', process.env.ELEVENLABS_STT_MODEL || 'scribe_v1');
  out.append('file', file, 'speech.webm');
  const res = await fetch(`${BASE}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key() }, body: out });
  if (!res.ok) throw new HttpError(502, 'Could not transcribe right now.');
  const j: any = await res.json();
  return { text: String(j?.text || '').trim(), language: j?.language_code || null };
}
