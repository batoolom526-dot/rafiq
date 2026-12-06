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

async function call(payload: any) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(process.env.GEMINI_API_KEY) },
    body: JSON.stringify(payload),
  });
  if (res.status === 429) throw new HttpError(429, 'The free AI quota is used up for now. Try again later.');
  if (res.status === 400 || res.status === 403) throw new HttpError(503, 'Gemini key or model is invalid.');
  if (!res.ok) throw new HttpError(502, 'AI is temporarily unavailable.');
  const j: any = await res.json();
  return (j?.candidates?.[0]?.content?.parts || []) as any[];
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

export async function geminiComplete(prompt: string, history: Turn[], json: boolean) {
  const parts = await call({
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
