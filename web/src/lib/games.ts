/* Revision games: turn the user's flashcards, notes and uploaded files into a small
   "game pack" (fact reels, true/false statements, multiple-choice questions). */
import type { Note, Notebook } from './types';
import { askJSON } from './ai';

export interface Fact { e: string; h: string; t: string }
export interface TF { s: string; ok: boolean; why?: string }
export interface MCQ { q: string; options: string[]; answer: number; why?: string }
export interface Pack { sig: string; facts: Fact[]; tf: TF[]; mcq: MCQ[]; ai: boolean }
export interface GameSource { id: string; title: string; kind: 'notebook' | 'notes'; sig: string; text: string; cards: { q: string; a: string }[] }

const EMOJI = ['💡', '🧠', '⚡', '🔥', '👀', '🚀', '✨', '🎯', '🤯', '📌', '🧩', '🌟'];
export const shuffle = <T,>(a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

/** Everything the user could play with: each notebook, each notes category, and all notes. */
export function gameSources(notebooks: Notebook[], notes: Note[], allNotesLabel: string): GameSource[] {
  const out: GameSource[] = [];
  for (const nb of notebooks) {
    const text = nb.sources.map((s) => `${s.name}\n${s.text}`).join('\n\n').slice(0, 40000);
    const cards = nb.cards.map((c) => ({ q: c.front, a: c.back }));
    if (!text.trim() && cards.length < 2) continue;
    out.push({ id: 'nb:' + nb.id, title: nb.title, kind: 'notebook', text, cards, sig: hash(text.length + ':' + cards.map((c) => c.q).join('|')) });
  }
  const real = notes.filter((n) => n.body.trim());
  const noteText = (ns: Note[]) => ns.map((n) => `${n.title}\n${n.body}`).join('\n\n').slice(0, 40000);
  const cats = [...new Set(real.map((n) => n.category.trim()).filter(Boolean))];
  for (const c of cats) {
    const ns = real.filter((n) => n.category.trim() === c);
    const text = noteText(ns);
    out.push({ id: 'cat:' + c, title: c, kind: 'notes', text, cards: [], sig: hash(text) });
  }
  if (real.length) {
    const text = noteText(real);
    out.push({ id: 'notes:all', title: allNotesLabel, kind: 'notes', text, cards: [], sig: hash(text) });
  }
  return out;
}

/** Offline pack from flashcards (needs 4+ cards). */
export function localPack(src: GameSource): Pack | null {
  const cs = src.cards.filter((c) => c.q.trim() && c.a.trim());
  if (cs.length < 4) return null;
  const facts = cs.map((c, i) => ({ e: EMOJI[i % EMOJI.length], h: c.q, t: c.a }));
  const tf: TF[] = cs.map((c, i) => {
    const truth = Math.random() < 0.5;
    const other = cs[(i + 1 + Math.floor(Math.random() * (cs.length - 1))) % cs.length];
    return truth ? { s: `${c.q} → ${c.a}`, ok: true } : { s: `${c.q} → ${other.a}`, ok: false, why: c.a };
  });
  const mcq: MCQ[] = cs.map((c) => {
    const wrong = shuffle(cs.filter((o) => o.a !== c.a)).slice(0, 3).map((o) => o.a);
    const options = shuffle([c.a, ...wrong]);
    return { q: c.q, options, answer: options.indexOf(c.a) };
  });
  return { sig: src.sig, facts, tf, mcq, ai: false };
}

const KEY = 'rafiq-game-packs';
const readAll = (): Record<string, Pack> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
};
export function savedPack(src: GameSource): Pack | null {
  const p = readAll()[src.id];
  return p && p.sig === src.sig ? p : null;
}
function savePack(id: string, p: Pack) {
  try {
    const all = readAll();
    all[id] = p;
    const ids = Object.keys(all);
    if (ids.length > 8) delete all[ids[0]];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

/** The best pack we have without asking the AI. */
export const packFor = (src: GameSource) => savedPack(src) || localPack(src);

const clean = (p: Partial<Pack>): Omit<Pack, 'sig' | 'ai'> => ({
  facts: (p.facts || []).filter((f) => f && f.t).map((f) => ({ e: String(f.e || '💡').slice(0, 4), h: String(f.h || ''), t: String(f.t) })).slice(0, 20),
  tf: (p.tf || []).filter((x) => x && x.s && typeof x.ok === 'boolean').map((x) => ({ s: String(x.s), ok: x.ok, why: x.why ? String(x.why) : undefined })).slice(0, 20),
  mcq: (p.mcq || [])
    .filter((m) => m && m.q && Array.isArray(m.options) && m.options.length >= 2 && Number(m.answer) >= 0 && Number(m.answer) < m.options.length)
    .map((m) => ({ q: String(m.q), options: m.options.map(String).slice(0, 4), answer: Number(m.answer), why: m.why ? String(m.why) : undefined }))
    .filter((m) => m.answer < m.options.length)
    .slice(0, 15),
});

/** Ask the AI for a fresh pack from the source text (and cards). Saved per source. */
export async function aiPack(src: GameSource): Promise<Pack> {
  const cards = src.cards.slice(0, 40).map((c) => `Q: ${c.q}\nA: ${c.a}`).join('\n');
  const prompt =
    `You make revision games for a student with ADHD. From the material below, write:
- "facts": 15 bite-size fact cards. "e" one fitting emoji, "h" a punchy meme-style hook (max 8 words, fun, like a viral short video caption), "t" the fact itself (max 30 words, accurate, easy).
- "tf": 15 true/false statements ("s"), about half false. False ones must be plausible mistakes. "ok" true/false. "why" one short sentence with the correct fact.
- "mcq": 10 multiple-choice questions, 4 options, "answer" is the 0-based index of the correct option, "why" one short sentence.
Test understanding of the key ideas, not trivia. Every fact must come from the material. Write in the same language as the material.
MATERIAL:
${src.text.slice(0, 30000)}
${cards ? 'FLASHCARDS:\n' + cards : ''}
Reply with only JSON: {"facts":[{"e":"💡","h":"...","t":"..."}],"tf":[{"s":"...","ok":true,"why":"..."}],"mcq":[{"q":"...","options":["a","b","c","d"],"answer":0,"why":"..."}]}`;
  let res: Partial<Pack>;
  try {
    res = await askJSON<Partial<Pack>>(prompt);
  } catch (e) {
    // the free AI is sometimes busy for a moment: try once more
    if ((e as { code?: string })?.code === 'off' || (e as { code?: string })?.code === 'denied') throw e;
    await new Promise((r) => setTimeout(r, 2500));
    res = await askJSON<Partial<Pack>>(prompt);
  }
  const c = clean(res || {});
  if (c.facts.length < 3 && c.tf.length < 3 && c.mcq.length < 3) throw new Error('empty');
  // top up thin sections from flashcards if we have them
  const local = localPack(src);
  const pack: Pack = {
    sig: src.sig,
    ai: true,
    facts: c.facts.length >= 3 ? c.facts : [...c.facts, ...(local?.facts || [])],
    tf: c.tf.length >= 3 ? c.tf : [...c.tf, ...(local?.tf || [])],
    mcq: c.mcq.length >= 3 ? c.mcq : [...c.mcq, ...(local?.mcq || [])],
  };
  savePack(src.id, pack);
  return pack;
}

/* ---------- tiny sound effects ---------- */
let ctx: AudioContext | null = null;
export const muted = () => {
  try {
    return localStorage.getItem('rafiq-game-mute') === '1';
  } catch {
    return false;
  }
};
export const setMuted = (m: boolean) => {
  try {
    localStorage.setItem('rafiq-game-mute', m ? '1' : '0');
  } catch {}
};
export function sfx(kind: 'ok' | 'bad' | 'pop' | 'win' | 'hit') {
  if (muted()) return;
  try {
    ctx = ctx || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const notes: Record<string, [number, number][]> = {
      ok: [[660, 0], [990, 0.08]],
      bad: [[220, 0], [170, 0.1]],
      pop: [[880, 0]],
      hit: [[140, 0], [90, 0.06]],
      win: [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.36]],
    };
    for (const [f, d] of notes[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === 'bad' || kind === 'hit' ? 'square' : 'triangle';
      o.frequency.value = f;
      const t = ctx.currentTime + d;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(kind === 'bad' || kind === 'hit' ? 0.05 : 0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    }
  } catch {}
}

/* ---------- best scores ---------- */
export function best(game: string): number {
  try {
    return Number(localStorage.getItem('rafiq-game-best:' + game) || 0);
  } catch {
    return 0;
  }
}
export function setBest(game: string, score: number): boolean {
  if (score <= best(game)) return false;
  try {
    localStorage.setItem('rafiq-game-best:' + game, String(score));
  } catch {}
  return true;
}
