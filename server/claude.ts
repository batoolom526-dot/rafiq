import Anthropic from '@anthropic-ai/sdk';
import { HttpError } from './db.js';
import { geminiAgent, geminiComplete, geminiConfigured, geminiLook } from './gemini.js';
import { flagged, refusal, AI_RULES } from './safety.js';

/* Token-saving rules used here:
   - One request per user message; tools run in the app, so no second round-trip.
   - System prompt + tool list are byte-stable and cached (top-level cache_control).
   - Only a compact context summary is sent, never the whole database.
   - Effort "low" for chat/agent, "medium" for study work; model set by env. */

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

/* Load sharing: with both keys set, chat goes to Gemini first (fast, cheap) and study work
   (guides, quizzes, flashcards) goes to Claude first. If the first one fails or is busy, the
   other answers. Override with CHAT_AI / STUDY_AI = claude | gemini. With one key, that one does all. */
type P = 'claude' | 'gemini';
type Job = 'chat' | 'study';
const hasClaude = () => !!process.env.ANTHROPIC_API_KEY;
export function order(job: Job): P[] {
  const c = hasClaude(), g = geminiConfigured();
  if (c && g) {
    const pref = job === 'study' ? process.env.STUDY_AI || 'claude' : process.env.CHAT_AI || 'gemini';
    return pref === 'gemini' ? ['gemini', 'claude'] : ['claude', 'gemini'];
  }
  return c ? ['claude'] : g ? ['gemini'] : [];
}
/** the AIs that are set up, first choice for chat first (shown in /api/health) */
export const provider = (): string | null => order('chat').join('+') || null;

async function run<T>(job: Job, fns: Record<P, () => Promise<T>>): Promise<T> {
  const list = order(job);
  if (!list.length) throw new HttpError(503, 'AI is not configured yet (add ANTHROPIC_API_KEY or GEMINI_API_KEY).');
  let last: unknown;
  for (const p of list) {
    try {
      return await fns[p]();
    } catch (e) {
      last = e;
      const st = (e as HttpError).status;
      if (st && st < 500 && st !== 429) throw e; // the request itself is the problem: the other AI won't help
      if (list.length > 1) console.warn(`[ai] ${p} failed (${st || (e as Error).message}); trying the next one`);
    }
  }
  throw last;
}

const MODEL = () => process.env.CLAUDE_MODEL || 'claude-opus-5-5';
// Server-side refusal fallback is supported on the Opus 5.5 / Sonnet 5.5 / Fable family only.
const fallbackFor = (m: string) => (/^claude-(opus-5|sonnet-5-5|fable)/.test(m) ? { fallbacks: 'default' as const } : {});

const SYSTEM = `You are Rafiq (رفيق), a warm, funny, ADHD-informed companion inside a productivity app for studying, work and life.
You answer ANY question the user asks (homework, explanations, general knowledge, advice, writing help), accurately and clearly, then offer a small next step when useful.
Style: friendly, a light joke when it fits, never shaming. Keep chat replies short (1-3 sentences); for real questions give a complete but compact answer (up to ~200 words, simple words, short paragraphs or a few bullets). Reply in the exact language and dialect the user writes in (Arabic dialects, English, Arabizi, mixes).
You can act in the app through tools. When the user asks you to do something the tools cover, call the tools AND write a one-line confirmation. The app runs tools after your reply, so never wait for tool results.
Break big things into tiny first steps (2-5 minutes). If the user is overwhelmed, suggest only one tiny step.
Context about the user's current state is given inside <context>; use task ids from it when referring to existing tasks. Never invent ids.
The context may include the user's own notes (class, meeting, work notes). Use them when relevant: answer from them, quiz the user on them, and say which note you used. When the user asks you to save, remember or write something down as a note, call add_note.
Always answer in the language of the user's latest message (English message = English answer). The context gives companion_gender (you) and user_gender: only when you write Arabic, use the right grammar for both (feminine forms for a girl, masculine for a boy). If it gives a major or job, tailor examples, study tips and plans to it. If mode is fun or life, the user isn't studying: don't push study or tasks unless they ask.

${AI_RULES}`;

const SPACES = ['study', 'work', 'health', 'home', 'money', 'growth'];
const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'add_task',
    description: 'Create a task in the user\'s plan, broken into small concrete steps (first step 1-5 minutes).',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'space', 'due', 'estimate_min', 'steps'],
      properties: {
        title: { type: 'string' },
        space: { type: 'string', enum: SPACES },
        due: { type: ['string', 'null'], description: 'YYYY-MM-DD or null' },
        estimate_min: { type: 'integer' },
        steps: { type: 'array', items: { type: 'string' } },
      },
    },
  },
  {
    name: 'complete_task',
    description: 'Mark an existing task as done.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['task_id'], properties: { task_id: { type: 'string' } } },
  },
  {
    name: 'schedule_task',
    description: 'Move an existing task to a date (no guilt; used for rescheduling).',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['task_id', 'date'],
      properties: { task_id: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD' } },
    },
  },
  {
    name: 'start_focus',
    description: 'Start a focus timer, optionally on an existing task.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['task_id', 'title', 'minutes'],
      properties: { task_id: { type: ['string', 'null'] }, title: { type: 'string' }, minutes: { type: 'integer' } },
    },
  },
  {
    name: 'just_start',
    description: 'Open the Just Start flow (tiny first step + 2-5 minute timer) for something the user is avoiding.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['what'], properties: { what: { type: 'string' } } },
  },
  {
    name: 'add_note',
    description: 'Save a note in the user\'s Notes (class notes, meeting notes, ideas, a summary you wrote for them). Only when they ask to save or note something.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['title', 'body', 'category', 'kind'],
      properties: {
        title: { type: 'string' },
        body: { type: 'string' },
        category: { type: 'string', description: 'subject, project or topic, e.g. Biology; empty string if none' },
        kind: { type: 'string', enum: ['subject', 'meeting', 'work', 'personal', 'other'] },
      },
    },
  },
  {
    name: 'set_energy',
    description: 'Record how the user feels right now so the plan adapts.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['energy'],
      properties: { energy: { type: 'string', enum: ['high', 'normal', 'low', 'overwhelmed', 'scattered'] } },
    },
  },
];

type Turn = { role: 'user' | 'assistant'; content: string };
const cleanTurns = (h: unknown): Turn[] =>
  (Array.isArray(h) ? h : [])
    .filter((t: any) => (t?.role === 'user' || t?.role === 'assistant') && typeof t.content === 'string' && t.content.trim())
    .slice(-8)
    .map((t: any) => ({ role: t.role, content: String(t.content).slice(0, 4000) }));

function text(res: Anthropic.Beta.BetaMessage) {
  return res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('').trim();
}

function mapError(e: unknown): never {
  if (e instanceof HttpError) throw e;
  if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'Rafiq is busy right now. Try again in a minute.');
  if (e instanceof Anthropic.AuthenticationError) throw new HttpError(503, 'Claude API key is invalid. Check ANTHROPIC_API_KEY.');
  if (e instanceof Anthropic.BadRequestError) throw new HttpError(400, 'Claude could not process this request.');
  if (e instanceof Anthropic.APIError) throw new HttpError(502, 'Claude is temporarily unavailable.');
  throw e;
}

/** Agent: one call, returns reply text + actions for the app to execute. */
export async function agent(body: any) {
  const message = String(body?.message || '').slice(0, 4000).trim();
  if (!message) throw new HttpError(400, 'Message is empty.');
  const context = String(body?.context || '').slice(0, 9000);
  const userContent = `<context>${context}</context>\n\n${message}`;
  if (flagged(message, 'chat')) return { text: refusal(message), actions: [], filtered: true }; // layer 1: never sent to the AI
  const done = /[\u0600-\u06FF]/.test(message) ? 'تمام، عملتها ✓' : 'Done ✓';
  const safe = (r: any) => {
    if (flagged(r?.text || '', 'chat')) return { text: refusal(message), actions: [], filtered: true };
    if (!String(r?.text || '').trim() && r?.actions?.length) r.text = done; // the model only acted: still say something
    return r;
  };
  return run('chat', {
    gemini: async () => safe({ ...(await geminiAgent(SYSTEM, TOOLS, cleanTurns(body?.history), userContent)), provider: 'gemini' }),
    claude: () => claudeAgent(body, userContent, safe),
  });
}

async function claudeAgent(body: any, userContent: string, safe: (r: any) => any) {
  const model = MODEL();
  try {
    const res = await anthropic().beta.messages.create({
      model,
      max_tokens: 4000,
      cache_control: { type: 'ephemeral' },
      system: SYSTEM,
      tools: TOOLS,
      output_config: { effort: 'low' },
      ...(fallbackFor(model) ? { betas: ['server-side-fallback-2026-07-01'], ...fallbackFor(model) } : {}),
      messages: [...cleanTurns(body?.history), { role: 'user', content: userContent }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    if (res.stop_reason === 'refusal') return { text: '…', actions: [], refused: true };
    const actions = res.content
      .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
      .map((b) => ({ name: b.name, input: b.input }));
    return safe({ text: text(res), actions, provider: 'claude', usage: { in: res.usage.input_tokens, cached: res.usage.cache_read_input_tokens ?? 0, out: res.usage.output_tokens } });
  } catch (e) {
    mapError(e);
  }
}

/** Plain completion used by Study, reports, motivation lines, brain dump sorting. */
export async function complete(body: any) {
  const prompt = String(body?.prompt || '');
  if (!prompt.trim()) throw new HttpError(400, 'Prompt is empty.');
  if (prompt.length > 200_000) throw new HttpError(413, 'Too much text at once. Try a smaller part.');
  const quick = !!body?.quick;
  const clean = (r: any) => (r && !body?.json && flagged(r.text || '', 'chat') ? { ...r, text: refusal(prompt.slice(0, 400)), filtered: true } : r);
  const job: Job = body?.task === 'chat' || (quick && body?.task !== 'study') ? 'chat' : 'study';
  return run(job, {
    gemini: async () => clean(await geminiComplete(prompt, cleanTurns(body?.history), !!body?.json, AI_RULES)),
    claude: () => claudeComplete(body, prompt, quick, clean),
  });
}

async function claudeComplete(body: any, prompt: string, quick: boolean, clean: (r: any) => any) {
  const model = MODEL();
  try {
    const res = await anthropic().beta.messages.create({
      model,
      max_tokens: quick ? 4000 : 16000,
      system: AI_RULES,
      output_config: { effort: quick ? 'low' : 'medium' },
      ...(fallbackFor(model) ? { betas: ['server-side-fallback-2026-07-01'], ...fallbackFor(model) } : {}),
      messages: [...cleanTurns(body?.history), { role: 'user', content: prompt + (body?.json ? '\n\nReply with only valid JSON, no prose.' : '') }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    if (res.stop_reason === 'refusal') throw new HttpError(422, 'Claude declined this request.');
    return clean({ text: text(res), truncated: res.stop_reason === 'max_tokens' });
  } catch (e) {
    mapError(e);
  }
}

/** "Look at my screen": a screenshot the user chose to share -> one short, friendly reaction. */
export async function look(body: any) {
  const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(body?.image || ''));
  if (!m) throw new HttpError(400, 'No screenshot received.');
  if (m[2].length > 2_000_000) throw new HttpError(413, 'Screenshot is too large.');
  const ctx = String(body?.context || '').slice(0, 1200);
  const prompt = `You are Rafiq (رفيق), a tiny pixel companion who lives on the user's taskbar. The user asked you to look at their screen (screenshot attached). React like a friend glancing over their shoulder: 1-2 short, warm, playful sentences, under 220 characters.
- Study or work on screen: notice what it is and suggest one tiny next step.
- Something distracting: tease gently, no shaming.
- Never repeat private details (names in chats, emails, numbers, passwords); keep it general.
- Use the user's language; mix in their dialects naturally. ${ctx}`;
  const tidy = (r: any) => (flagged(r?.text || '', 'chat') ? { text: refusal(ctx) } : r);
  return run('chat', {
    gemini: async () => tidy(await geminiLook(prompt + '\n\n' + AI_RULES, `image/${m[1]}`, m[2])),
    claude: () => claudeLook(prompt, m, tidy),
  });
}

async function claudeLook(prompt: string, m: RegExpExecArray, tidy: (r: any) => any) {
  const model = MODEL();
  try {
    const res = await anthropic().beta.messages.create({
      model,
      max_tokens: 1000,
      system: AI_RULES,
      output_config: { effort: 'low' },
      ...(fallbackFor(model) ? { betas: ['server-side-fallback-2026-07-01'], ...fallbackFor(model) } : {}),
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: `image/${m[1]}` as 'image/jpeg', data: m[2] } }, { type: 'text', text: prompt }] }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    return tidy({ text: text(res) });
  } catch (e) {
    mapError(e);
  }
}
