/* Study guides, modelled on the two reference guides:
   - Guide mode (the revision kit): the whole story in one line, sections with worked examples
     and memory tricks, a key-terms sheet, flashcards, a quiz, thinking questions with model
     answers, practice problems and an exam-traps checklist, with XP and a readiness score.
   - Quest mode (bite-sized): one small card at a time, a short lesson with a memory trick,
     then a question; levels, boss rounds and a hard mode.
   The AI fills a fixed structure (JSON); the app draws it, so every guide looks the same,
   works in English and Arabic and can be reopened offline. */
import type { Notebook } from './types';
import { askJSON } from './ai';
import { useApp } from './store';

export interface MCQ { q: string; options: string[]; answer: number; why?: string; s?: number }
export interface Point { h: string; t: string }
export interface Section {
  title: string;
  why: string; // one line: why this matters / where it fits
  points: Point[]; // the key ideas, short
  example?: { title: string; steps: string[] }; // worked example, step by step
  trick?: string; // memory trick
  check: MCQ; // one question to check understanding
}
export interface StudyGuide {
  v: 1;
  made: number;
  lang: 'en' | 'ar';
  title: string;
  hook: string; // one sentence: what this subject is really about
  story: string; // "the whole story in one line" paragraph
  map: { t: string; d: string }[]; // ordered steps of the story
  sections: Section[];
  terms: { term: string; def: string }[]; // key terms / formula sheet
  traps: string[]; // exam traps checklist
  // second part (written after the first)
  quiz?: MCQ[];
  hard?: MCQ[];
  think?: { q: string; model: string; points: string[] }[];
  practice?: { q: string; steps: string[]; answer: string }[];
  /** true while the practice part is still being written */
  pending?: boolean;
}
export interface GuideProgress { xp: number; done: Record<string, 1> }

const MAX = 45000;
const material = (nb: Notebook) => {
  const src = nb.sources.map((s, i) => `[S${i + 1}] ${s.name}\n${s.text}`).join('\n\n');
  const cards = nb.cards.slice(0, 60).map((c) => `Q: ${c.front}\nA: ${c.back}`).join('\n');
  return (src + (cards ? '\n\nFLASHCARDS THE STUDENT MADE:\n' + cards : '')).slice(0, MAX);
};

function voice() {
  const p = useApp.getState().data.profile;
  const about = [p.major && `They study ${p.major}.`, p.job && `They work as ${p.job}.`].filter(Boolean).join(' ');
  const lang =
    p.lang === 'ar'
      ? `Write in friendly, clear spoken Arabic (like a smart classmate explaining, e.g. Levantine "يعني، بس، هيك"), but KEEP technical terms, names and formulas in the language of the material (usually English), e.g. "الـ Beta بيقيس الـ market risk". Use Western digits. Every text field (titles, traps, explanations, options) follows this rule, not just the sections.`
      : 'Write in clear, friendly English.';
  return `The student has ADHD: short sentences, one idea per line, concrete examples, no filler, no walls of text. ${about} ${lang}`;
}

const PART1 = (nb: Notebook) => `You are making an exam-focused study guide (not a summary) from the student's material, like an excellent tutor's revision kit.
${voice()}
Write:
- "title": short guide title.
- "hook": one sentence on what this material is really about and why it matters.
- "story": 2-3 sentences that connect ALL the parts into one line of logic ("X lets you measure Y, which feeds Z…"). If the student understands this chain they understand most of the exam.
- "map": 4-8 ordered steps of that chain, each {"t": short name, "d": 6-12 words}.
- "sections": 4-9 sections following the map order. Each: "title", "why" (one line), "points" 3-6 items {"h": key idea in 2-6 words, "t": 1-2 short sentences, accurate, from the material}, optional "example" {"title", "steps": 2-6 steps} with a worked example using numbers or a concrete case FROM THE MATERIAL when it has any, optional "trick" (a short memory trick, mnemonic or comparison), and "check": one multiple-choice question {"q","options":[4],"answer":0-based index,"why"} testing understanding, not trivia.
- "terms": 8-20 key terms or formulas {"term","def"} (formulas written plainly, e.g. "k = kRF + β(kM − kRF)").
- "traps": 5-10 common exam mistakes/traps as short checklist lines ("Don't forget D1 = D0(1+g)").
Everything must come from the material. Don't invent facts. Mention slide/source wording when useful.
MATERIAL:
${material(nb)}
Reply with only JSON: {"title":"","hook":"","story":"","map":[{"t":"","d":""}],"sections":[{"title":"","why":"","points":[{"h":"","t":""}],"example":{"title":"","steps":[""]},"trick":"","check":{"q":"","options":["","","",""],"answer":0,"why":""}}],"terms":[{"term":"","def":""}],"traps":[""]}`;

const PART2 = (nb: Notebook, g: StudyGuide) => `You are writing the practice part of an exam study guide. The guide has these sections (index: title):
${g.sections.map((s, i) => `${i}: ${s.title}`).join('\n')}
${voice()}
Write:
- "quiz": 12-16 multiple-choice questions spread across the sections; "s" is the section index; "answer" the 0-based correct option; "why" one sentence. Mix recall, application and "which is FALSE" questions. Plausible wrong options.
- "hard": 8-12 harder exam-style questions ("hard mode"): exact details, tricky wording, scenarios that must be classified. Same shape, with "s".
- "think": 3-6 critical-thinking questions that separate understanding from memorizing, each {"q","model": a model answer in 3-5 sentences,"points": 2-4 key points a good answer must include}.
- "practice": 3-8 practice problems or scenarios with a full worked solution {"q","steps":[step by step],"answer": final short answer}. Use numbers when the material has calculations; otherwise use realistic cases to classify or explain.
Everything must come from the material.
MATERIAL:
${material(nb).slice(0, 30000)}
Reply with only JSON: {"quiz":[{"q":"","options":["","","",""],"answer":0,"why":"","s":0}],"hard":[],"think":[{"q":"","model":"","points":[""]}],"practice":[{"q":"","steps":[""],"answer":""}]}`;

const str = (x: unknown, n = 600) => String(x ?? '').trim().slice(0, n);
const mcq = (m: any, sections: number): MCQ | null => {
  if (!m || !m.q || !Array.isArray(m.options)) return null;
  const options = m.options.map((o: unknown) => str(o, 300)).filter(Boolean).slice(0, 6);
  const answer = Number(m.answer);
  if (options.length < 2 || !(answer >= 0 && answer < options.length)) return null;
  const s = Number(m.s);
  return { q: str(m.q), options, answer, why: m.why ? str(m.why) : undefined, s: s >= 0 && s < sections ? s : undefined };
};

function cleanPart1(r: any): Omit<StudyGuide, 'v' | 'made' | 'lang'> {
  const sections: Section[] = (Array.isArray(r?.sections) ? r.sections : [])
    .map((s: any) => {
      const check = mcq(s?.check, 99);
      const points = (Array.isArray(s?.points) ? s.points : []).map((p: any) => ({ h: str(p?.h, 120), t: str(p?.t) })).filter((p: Point) => p.t);
      if (!s?.title || !points.length) return null;
      const ex = s.example && Array.isArray(s.example.steps) && s.example.steps.length ? { title: str(s.example.title, 200), steps: s.example.steps.map((x: unknown) => str(x)).filter(Boolean).slice(0, 8) } : undefined;
      return { title: str(s.title, 120), why: str(s.why, 300), points: points.slice(0, 8), example: ex, trick: s.trick ? str(s.trick, 300) : undefined, check: check || { q: '', options: [], answer: 0 } };
    })
    .filter(Boolean)
    .slice(0, 10);
  if (sections.length < 2) throw new Error('empty');
  return {
    title: str(r.title, 120),
    hook: str(r.hook, 300),
    story: str(r.story, 900),
    map: (Array.isArray(r.map) ? r.map : []).map((m: any) => ({ t: str(m?.t, 80), d: str(m?.d, 160) })).filter((m: { t: string }) => m.t).slice(0, 9),
    sections,
    terms: (Array.isArray(r.terms) ? r.terms : []).map((x: any) => ({ term: str(x?.term, 120), def: str(x?.def, 400) })).filter((x: { term: string; def: string }) => x.term && x.def).slice(0, 30),
    traps: (Array.isArray(r.traps) ? r.traps : []).map((x: unknown) => str(x, 300)).filter(Boolean).slice(0, 12),
  };
}

function cleanPart2(r: any, n: number): Pick<StudyGuide, 'quiz' | 'hard' | 'think' | 'practice'> {
  const list = (x: unknown) => (Array.isArray(x) ? x : []);
  return {
    quiz: list(r?.quiz).map((m) => mcq(m, n)).filter(Boolean).slice(0, 20) as MCQ[],
    hard: list(r?.hard).map((m) => mcq(m, n)).filter(Boolean).slice(0, 15) as MCQ[],
    think: list(r?.think).map((x: any) => ({ q: str(x?.q), model: str(x?.model, 1500), points: list(x?.points).map((p) => str(p, 200)).filter(Boolean).slice(0, 5) })).filter((x) => x.q && x.model).slice(0, 8),
    practice: list(r?.practice).map((x: any) => ({ q: str(x?.q, 1200), steps: list(x?.steps).map((p) => str(p, 500)).filter(Boolean).slice(0, 10), answer: str(x?.answer, 300) })).filter((x) => x.q && x.steps.length).slice(0, 10),
  };
}

/** Write a guide in two parts; onPart1 lets the screen show the guide while part 2 is written. */
export async function makeGuide(nb: Notebook, onPart1: (g: StudyGuide) => void): Promise<StudyGuide> {
  const lang = useApp.getState().data.profile.lang;
  let part1: Omit<StudyGuide, 'v' | 'made' | 'lang'>;
  try {
    part1 = cleanPart1(await askJSON<any>(PART1(nb), { task: 'study' }));
  } catch (e) {
    if ((e as { code?: string })?.code === 'off' || (e as { code?: string })?.code === 'denied') throw e;
    part1 = cleanPart1(await askJSON<any>(PART1(nb), { task: 'study' })); // one more try (bad JSON, busy AI)
  }
  const g: StudyGuide = { v: 1, made: Date.now(), lang, ...part1 };
  onPart1({ ...g, pending: true });
  for (let k = 0; k < 2; k++) {
    try {
      const r2 = await askJSON<any>(PART2(nb, g), { task: 'study' });
      const p2 = cleanPart2(r2, g.sections.length);
      if ((p2.quiz || []).length >= 3) return { ...g, ...p2 };
    } catch {}
  }
  return g; // part 2 can be retried from the guide ("Write the practice part")
}
export async function makePractice(nb: Notebook, g: StudyGuide): Promise<StudyGuide> {
  const r2 = await askJSON<any>(PART2(nb, g), { task: 'study' });
  return { ...g, ...cleanPart2(r2, g.sections.length) };
}

/* ---------- progress, XP and readiness ---------- */
export const XP = { section: 20, check: 10, quiz: 10, hard: 15, think: 15, practice: 15, card: 5, level: 25, trap: 0 };
export const LEVELS = { en: ['Beginner', 'Getting it', 'Solid', 'Exam-ready', 'Master'], ar: ['مبتدئ', 'بلّشت أفهم', 'ثابت', 'جاهز للامتحان', 'معلّم'] };

/** Everything that counts toward readiness, as progress keys. */
export function readinessKeys(g: StudyGuide): string[] {
  return [
    ...g.sections.map((_, i) => 'sec-' + i),
    ...g.sections.map((_, i) => 'chk-' + i),
    ...(g.quiz || []).map((_, i) => 'q-' + i),
    ...(g.think || []).map((_, i) => 'th-' + i),
    ...(g.practice || []).map((_, i) => 'pr-' + i),
    ...questLevels(g).map((_, i) => 'lv-' + i),
  ];
}
export function readiness(g: StudyGuide | undefined, p: GuideProgress | undefined): number {
  if (!g) return 0;
  const keys = readinessKeys(g);
  if (!keys.length) return 0;
  const done = keys.filter((k) => p?.done[k]).length;
  return Math.round((done / keys.length) * 100);
}
export const levelOf = (xp: number) => Math.min(4, Math.floor(xp / 150));

/* ---------- quest mode, built from the guide ---------- */
export type QuestCard = { kind: 'learn'; title: string; body: string[]; trick?: string } | ({ kind: 'q' } & MCQ);
export interface QuestLevel { title: string; boss?: boolean; hard?: boolean; cards: QuestCard[]; s?: number }

/** One level per section (2-3 lesson cards with questions between them), a boss round after
    every 3 sections, and a hard-mode level at the end. */
export function questLevels(g: StudyGuide): QuestLevel[] {
  const out: QuestLevel[] = [];
  const quiz = g.quiz || [];
  g.sections.forEach((s, i) => {
    const cards: QuestCard[] = [];
    const chunks: Point[][] = [];
    for (let k = 0; k < s.points.length; k += 2) chunks.push(s.points.slice(k, k + 2));
    const qs: MCQ[] = [...(s.check.q ? [s.check] : []), ...quiz.filter((q) => q.s === i)];
    chunks.forEach((c, k) => {
      cards.push({ kind: 'learn', title: k === 0 ? s.title : c[0].h, body: c.map((p) => (p.h && k === 0 ? `${p.h}: ${p.t}` : p.t)), trick: k === chunks.length - 1 ? s.trick : undefined });
      const q = qs.shift();
      if (q) cards.push({ kind: 'q', ...q });
    });
    qs.slice(0, 2).forEach((q) => cards.push({ kind: 'q', ...q }));
    out.push({ title: s.title, cards, s: i });
    if ((i + 1) % 3 === 0 || i === g.sections.length - 1) {
      const from = i - ((i + 1) % 3 === 0 ? 2 : i % 3);
      const pool = quiz.filter((q) => q.s !== undefined && q.s >= from && q.s <= i);
      const boss = (pool.length >= 3 ? pool : quiz).slice(-6);
      if (boss.length >= 3) out.push({ title: g.sections[from].title + (from !== i ? ' → ' + s.title : ''), boss: true, cards: boss.map((q) => ({ kind: 'q' as const, ...q })) });
    }
  });
  if ((g.hard || []).length >= 3) out.push({ title: 'Hard mode', hard: true, cards: (g.hard || []).map((q) => ({ kind: 'q' as const, ...q })) });
  return out;
}

/* ---------- what to do next in a subject ---------- */
export type Next =
  | { kind: 'materials' }
  | { kind: 'build' }
  | { kind: 'section'; i: number; title: string }
  | { kind: 'level'; i: number; title: string }
  | { kind: 'cards'; n: number }
  | { kind: 'quiz' }
  | { kind: 'done' };

export function nextIn(nb: Notebook, today: string): Next {
  if (!nb.sources.length && nb.cards.length < 4) return { kind: 'materials' };
  const g = nb.studyGuide;
  if (!g) return nb.sources.length ? { kind: 'build' } : { kind: 'cards', n: nb.cards.filter((c) => c.due <= today).length };
  const p = nb.guideProgress;
  const due = nb.cards.filter((c) => c.due <= today).length;
  if (due >= 5) return { kind: 'cards', n: due };
  const lv = questLevels(g);
  const li = lv.findIndex((_, i) => !p?.done['lv-' + i]);
  const si = g.sections.findIndex((_, i) => !p?.done['sec-' + i]);
  // alternate: read a section, then play its level
  if (si >= 0 && (li < 0 || lv[li].s === undefined || (lv[li].s as number) >= si)) return { kind: 'section', i: si, title: g.sections[si].title };
  if (li >= 0) return { kind: 'level', i: li, title: lv[li].title };
  if ((g.quiz || []).some((_, i) => !p?.done['q-' + i])) return { kind: 'quiz' };
  if (due) return { kind: 'cards', n: due };
  return { kind: 'done' };
}
