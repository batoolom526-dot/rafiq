import { HttpError } from './db.js';

/* Free-tier fallback used only when no Claude key is configured (prototype mode).
   Same inputs/outputs as the Claude path so the app doesn't care which one answered. */
export const geminiConfigured = () => !!process.env.GEMINI_API_KEY;

type Turn = { role: 'user' | 'assistant'; content: string };

// JSON-Schema (Claude tool format) -> Gemini OpenAPI subset
function toGemini(s: any): any {
  const types = Array.isArray(s.type) ? s.type : [s.type];
  const main = types.find((t: string) => t !== 'null') || 'string';
  const out: any = { type: main.toUpperCase() };
  if (types.includes('null')) out.nullable = true;
  if (s.description) out.description = s.description;
  if (s.enum) out.enum = s.enum;
  if (s.items) out.items = toGemini(s.items);
  if (s.properties) {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toGemini(v)]));
    if (s.required) out.required = s.required;
  }
  return out;
}

// Rafiq's replies are short, so keep the model's "thinking" as low as it goes: newer models
// (thinkingLevel) and 2.5 models (thinkingBudget) take different settings, so try in order.
// Google's own filter, on top of ours (layer 1) and the rules in the prompt (layer 2)
const SAFETY = [
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
];
const BLOCKED_TEXT = 'Let’s keep it friendly 🙂 I’m here for study, work and life. What should we do next?';

const THINKING = [{ thinkingLevel: 'minimal' }, { thinkingBudget: 0 }, null];
let thinkingIdx = 0;

async function post(model: string, payload: any) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(process.env.GEMINI_API_KEY) },
    body: JSON.stringify(payload),
  });
}

// When Google says "busy" (503/500) or the quota is hit (429): wait a moment and retry once,
// then try a second model (it has its own capacity and quota).
const BUSY = new Set([429, 500, 503]);
const models = () => {
  const main = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const backup = process.env.GEMINI_FALLBACK_MODEL || (main === 'gemini-flash-latest' ? 'gemini-flash-lite-latest' : 'gemini-flash-latest');
  return backup && backup !== main ? [main, backup] : [main];
};

async function call(payload: any) {
  const list = models();
  let last: unknown;
  for (let i = 0; i < list.length; i++) {
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      try {
        return await callModel(list[i], payload);
      } catch (e) {
        last = e;
        const st = (e as { busy?: number }).busy;
        if (!st) throw e; // a real error (bad key, bad request): don't hide it
        if (attempt === 0 && i === 0 && st !== 429) await new Promise((r) => setTimeout(r, 1200));
        else break;
      }
    }
  }
  const st = (last as { busy?: number })?.busy;
  if (st === 429) throw new HttpError(429, 'The free AI quota is used up for now. Try again later.');
  throw new HttpError(502, 'AI is temporarily unavailable.');
}

async function callModel(model: string, payload: any) {
  const t0 = Date.now();
  let res: Response;
  for (;;) {
    const think = THINKING[thinkingIdx];
    const gen = { ...(payload.generationConfig || {}), ...(think ? { thinkingConfig: think } : {}) };
    res = await post(model, { ...payload, safetySettings: SAFETY, generationConfig: Object.keys(gen).length ? gen : undefined });
    if (res.status !== 400 || !THINKING[thinkingIdx]) break;
    const msg = await res.clone().text();
    if (!/thinking/i.test(msg)) break; // a different problem: report it below
    thinkingIdx++; // this model doesn't take that setting: use the next one from now on
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 500);
    console.error(`[gemini] ${model} HTTP ${res.status} after ${Date.now() - t0}ms: ${detail}`);
    if (BUSY.has(res.status)) throw Object.assign(new Error('busy'), { busy: res.status });
    if (res.status === 403 || (res.status === 400 && /api key|API_KEY/i.test(detail))) throw new HttpError(503, 'Gemini key or model is invalid.');
    throw new HttpError(502, 'AI is temporarily unavailable.');
  }
  const ms = Date.now() - t0;
  if (ms > 15000) console.warn(`[gemini] ${model} slow: ${ms}ms`);
  const j: any = await res.json();
  const cand = j?.candidates?.[0];
  if (j?.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST|SPII/.test(cand?.finishReason || '')) return [{ text: BLOCKED_TEXT }];
  return (cand?.content?.parts || []) as any[];
}

const contents = (history: Turn[], last: string) => [
  ...history.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
  { role: 'user', parts: [{ text: last }] },
];

export async function geminiAgent(system: string, tools: any[], history: Turn[], userContent: string) {
  const parts = await call({
    systemInstruction: { parts: [{ text: system }] },
    contents: contents(history, userContent),
    tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: toGemini(t.input_schema) })) }],
  });
  return {
    text: parts.map((p) => p.text || '').join('').trim(),
    actions: parts.filter((p) => p.functionCall).map((p) => ({ name: p.functionCall.name, input: p.functionCall.args || {} })),
  };
}

export async function geminiComplete(prompt: string, history: Turn[], json: boolean, system?: string) {
  const parts = await call({
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: contents(history, prompt),
    generationConfig: json ? { responseMimeType: 'application/json' } : undefined,
  });
  return { text: parts.map((p) => p.text || '').join('').trim(), truncated: false };
}

/** Vision fallback for "look at my screen". */
export async function geminiLook(prompt: string, mime: string, data: string) {
  const parts = await call({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime, data } }, { text: prompt }] }] });
  return { text: parts.map((p) => p.text || '').join('').trim() };
}
