/* On-device machine learning. Everything trains on the user's own history, in the browser,
   in milliseconds; nothing is uploaded. Two real models + learned statistics:
   1. Follow-through model (logistic regression): P(you actually start/finish a task)
      from its features. Used to pick the one thing and to size the first step.
   2. Space classifier (multinomial naive Bayes): learns how YOU file tasks
      ("call mom" -> home) from your own past tasks, replacing keyword rules as data grows.
   3. Learned stats: real-vs-estimated time, best focus hours, best weekday. */
import type { AppData, SpaceId, Task } from './types';
import { daysUntil, dayKey } from './util';

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/* ---------- 1. follow-through (logistic regression, SGD + L2) ---------- */
const FEATURES = ['bias', 'hasDue', 'dueSoon', 'importance', 'difficulty', 'long', 'stepsFirstSmall', 'postponed', 'study', 'work', 'evening'] as const;

function features(t: Task, now = Date.now()): number[] {
  const due = t.due ? daysUntil(t.due, dayKey(now)) : 99;
  const first = t.steps.find((s) => !s.done)?.minutes ?? t.estimateMin;
  const h = new Date(now).getHours();
  return [
    1,
    t.due ? 1 : 0,
    due <= 2 ? 1 : 0,
    (t.importance - 2) / 1,
    (t.difficulty - 2) / 1,
    t.estimateMin > 45 ? 1 : 0,
    first <= 5 ? 1 : 0,
    Math.min(t.postponed, 4) / 4,
    t.space === 'study' ? 1 : 0,
    t.space === 'work' ? 1 : 0,
    h >= 18 ? 1 : 0,
  ];
}

export interface FollowModel { w: number[]; n: number; accuracy: number | null }

/** Label = 1 if the task got done, 0 if it was postponed 2+ times or is 10+ days old and untouched. */
export function trainFollowThrough(d: AppData): FollowModel {
  const now = Date.now();
  const rows: { x: number[]; y: number }[] = [];
  for (const t of d.tasks) {
    if (t.status === 'done') rows.push({ x: features(t, t.createdAt), y: 1 });
    else if (t.postponed >= 2 || now - t.createdAt > 10 * 86400000) rows.push({ x: features(t, t.createdAt), y: 0 });
  }
  const w = new Array(FEATURES.length).fill(0);
  if (rows.length < 6) return { w, n: rows.length, accuracy: null };
  const lr = 0.15, l2 = 0.01;
  for (let epoch = 0; epoch < 60; epoch++) {
    for (const { x, y } of rows) {
      const p = sigmoid(x.reduce((a, xi, i) => a + xi * w[i], 0));
      for (let i = 0; i < w.length; i++) w[i] -= lr * ((p - y) * x[i] + l2 * w[i]);
    }
  }
  const correct = rows.filter(({ x, y }) => (sigmoid(x.reduce((a, xi, i) => a + xi * w[i], 0)) >= 0.5 ? 1 : 0) === y).length;
  return { w, n: rows.length, accuracy: correct / rows.length };
}

export function followProbability(m: FollowModel, t: Task): number | null {
  if (m.accuracy === null) return null;
  return sigmoid(features(t).reduce((a, xi, i) => a + xi * m.w[i], 0));
}

/** The factor that most lowers your follow-through, in plain words (for insights). */
export function biggestBlocker(m: FollowModel): string | null {
  if (m.accuracy === null) return null;
  const named: Record<string, string> = { long: 'long tasks', difficulty: 'hard tasks', postponed: 'tasks you already pushed back', evening: 'evening starts', hasDue: 'tasks with deadlines', study: 'study tasks', work: 'work tasks' };
  let worst: string | null = null, val = -0.15;
  FEATURES.forEach((f, i) => {
    if (named[f] && m.w[i] < val) {
      val = m.w[i];
      worst = named[f];
    }
  });
  return worst;
}
export function biggestHelper(m: FollowModel): string | null {
  if (m.accuracy === null) return null;
  const i = FEATURES.indexOf('stepsFirstSmall');
  return m.w[i] > 0.15 ? 'a tiny first step (5 minutes or less)' : null;
}

/* ---------- 2. space classifier (multinomial naive Bayes) ---------- */
const tokenize = (s: string) =>
  s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 1 && w.length < 30);

export function classifySpace(d: AppData, title: string): { space: SpaceId; confidence: number } | null {
  const labelled = d.tasks.filter((t) => d.profile.spaces.includes(t.space));
  if (labelled.length < 8) return null;
  const counts = new Map<SpaceId, Map<string, number>>();
  const totals = new Map<SpaceId, number>();
  const docs = new Map<SpaceId, number>();
  const vocab = new Set<string>();
  for (const t of labelled) {
    const m = counts.get(t.space) ?? new Map();
    for (const w of tokenize(t.title)) {
      m.set(w, (m.get(w) || 0) + 1);
      totals.set(t.space, (totals.get(t.space) || 0) + 1);
      vocab.add(w);
    }
    counts.set(t.space, m);
    docs.set(t.space, (docs.get(t.space) || 0) + 1);
  }
  const words = tokenize(title);
  if (!words.length) return null;
  const V = vocab.size || 1;
  const scores: [SpaceId, number][] = [];
  for (const [space, m] of counts) {
    let lp = Math.log((docs.get(space) || 0) / labelled.length);
    for (const w of words) lp += Math.log(((m.get(w) || 0) + 1) / ((totals.get(space) || 0) + V));
    scores.push([space, lp]);
  }
  scores.sort((a, b) => b[1] - a[1]);
  const max = scores[0][1];
  const z = scores.reduce((a, [, s]) => a + Math.exp(s - max), 0);
  const known = words.some((w) => vocab.has(w));
  return known ? { space: scores[0][0], confidence: 1 / z } : null;
}

/* ---------- 3. learned stats ---------- */
export function learnedInsights(d: AppData) {
  const follow = trainFollowThrough(d);
  const done = d.tasks.filter((t) => t.status === 'done' && t.estimateMin > 0 && t.actualMin > 0);
  const mirror = done.length >= 3 ? done.reduce((a, t) => a + t.actualMin, 0) / done.reduce((a, t) => a + t.estimateMin, 0) : null;
  const hours = new Array(24).fill(0);
  const days = new Array(7).fill(0);
  d.sessions.filter((s) => s.completed).forEach((s) => {
    hours[new Date(s.start).getHours()] += s.actualMin;
    days[new Date(s.start).getDay()] += s.actualMin;
  });
  const bestHour = Math.max(...hours) > 0 ? hours.indexOf(Math.max(...hours)) : null;
  const bestDay = Math.max(...days) > 0 ? days.indexOf(Math.max(...days)) : null;
  const starts = d.sessions.filter((s) => s.kind === 'start');
  const startToFinish = starts.length >= 3 ? starts.filter((s) => s.actualMin >= s.plannedMin).length / starts.length : null;
  return {
    samples: follow.n,
    modelReady: follow.accuracy !== null,
    accuracy: follow.accuracy,
    blocker: biggestBlocker(follow),
    helper: biggestHelper(follow),
    mirror: mirror ? Math.round(mirror * 10) / 10 : null,
    bestHour,
    bestDay,
    startToFinish,
    model: follow,
  };
}
