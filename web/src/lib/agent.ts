/* Rafiq as an agent: one AI call returns a short reply + actions, the app executes them.
   Backend (Claude, or free Gemini) when logged in; claude.ai or a personal Gemini key otherwise. */
import { useApp, todayCheckin } from './store';
import { useUI } from './ui';
import { activeProvider, askJSON, AIError } from './ai';
import { api, ApiError } from './api';
import { completeTask, startFocus } from './actions';
import { newTask, guessSpace, learnDialect } from './engine';
import { dayKey, uid } from './util';
import type { Energy, SpaceId } from './types';
import { notesContext } from './notes';

export interface AgentAction { name: string; input: any }
export interface AgentReply { text: string; actions: AgentAction[] }

/** Compact state summary (kept small on purpose: fewer tokens per message). */
export function buildContext(message = '') {
  const d = useApp.getState().data;
  const open = d.tasks.filter((t) => t.status === 'todo').slice(0, 15)
    .map((t) => `${t.id}|${t.title}|${t.space}${t.due ? '|due ' + t.due : ''}${t.scheduledFor ? '|on ' + t.scheduledFor : ''}`);
  const c = todayCheckin(d);
  return [
    `today=${dayKey()} ${new Date().toLocaleDateString('en', { weekday: 'long' })} ${new Date().toTimeString().slice(0, 5)}`,
    `name=${d.profile.name || '-'} energy=${c?.energy ?? 'unknown'} focus=${d.focus.phase}`,
    `spaces=${d.profile.spaces.join(',')}`,
    `companion_gender=female user_gender=${d.profile.gender || 'unknown'} (use correct Arabic grammar; if unknown, use the user's own wording or neutral forms)` +
      (d.profile.role ? ` role=${d.profile.role}` : '') + (d.profile.major ? ` major=${d.profile.major.slice(0, 60)}` : '') + (d.profile.job ? ` job=${d.profile.job.slice(0, 60)}` : ''),
    `tasks (id|title|space|due):`,
    ...open,
    ...notesContext(d.notes, message),
  ].join('\n');
}

const LOCAL_PROMPT = (message: string, history: { role: string; content: string }[]) => `You are Rafiq, a warm, funny, ADHD-informed companion in a productivity app. Answer ANY question (homework, explanations, general knowledge, advice) accurately: short for chat, up to ~200 simple words for real questions. Use the user's own language/dialect, never shaming.
You can act with these actions:
- add_task {title, space (study|work|health|home|money|growth), due (YYYY-MM-DD or null), estimate_min, steps (array of short strings, first step 1-5 min)}
- complete_task {task_id}
- schedule_task {task_id, date}
- start_focus {task_id or null, title, minutes}
- just_start {what}
- set_energy {energy: high|normal|low|overwhelmed|scattered}
- add_note {title, body, category, kind (subject|meeting|work|personal|other)} only when the user asks to save/note something
The context may include the user's own notes: use them when relevant and say which note you used.
Use task ids only from the context. Reply with JSON only: {"text": "...", "actions": [{"name": "...", "input": {...}}]}

<context>
${buildContext(message)}
</context>
${history.slice(-6).map((h) => `${h.role}: ${h.content}`).join('\n')}
user: ${message}`;

export async function runAgent(message: string, history: { role: 'user' | 'assistant'; content: string }[]): Promise<AgentReply> {
  learnDialect(message);
  const p = activeProvider();
  if (!p) throw new AIError('off');
  if (p === 'server') {
    try {
      const r = await api<AgentReply>('agent', { method: 'POST', body: JSON.stringify({ message, history: history.slice(-6), context: buildContext(message) }) });
      return { text: r.text || '', actions: Array.isArray(r.actions) ? r.actions : [] };
    } catch (e) {
      const st = (e as ApiError).status;
      throw new AIError(st === 429 ? 'rate' : st === 503 ? 'off' : 'fail', (e as Error).message);
    }
  }
  const r = await askJSON<AgentReply>(LOCAL_PROMPT(message, history), { quick: true });
  return { text: String(r?.text || ''), actions: Array.isArray(r?.actions) ? r.actions : [] };
}

/** Runs actions; returns human-readable notes of what happened. */
export function executeActions(actions: AgentAction[]): string[] {
  const done: string[] = [];
  const st = useApp.getState();
  const spaces = st.data.profile.spaces;
  for (const a of actions.slice(0, 8)) {
    const i = a?.input || {};
    try {
      if (a.name === 'add_task' && i.title) {
        const steps = (Array.isArray(i.steps) ? i.steps : []).slice(0, 8).map((s: unknown, k: number) => ({ id: uid(), title: String(s).slice(0, 140), minutes: k === 0 ? 3 : 10, done: false }));
        const space: SpaceId = spaces.includes(i.space) ? i.space : guessSpace(String(i.title), spaces);
        st.mutate((d) => {
          d.tasks.push(newTask({ title: String(i.title).slice(0, 140), space, due: /^\d{4}-\d{2}-\d{2}$/.test(i.due || '') ? i.due : undefined, estimateMin: Math.max(5, Math.min(480, Number(i.estimate_min) || 30)), steps }));
        });
        done.push('+ ' + i.title);
      } else if (a.name === 'complete_task' && st.data.tasks.some((t) => t.id === i.task_id && t.status === 'todo')) {
        completeTask(i.task_id);
        done.push('✓ ' + st.data.tasks.find((t) => t.id === i.task_id)!.title);
      } else if (a.name === 'schedule_task' && /^\d{4}-\d{2}-\d{2}$/.test(i.date || '')) {
        st.mutate((d) => {
          const t = d.tasks.find((x) => x.id === i.task_id);
          if (t) t.scheduledFor = i.date;
        });
      } else if (a.name === 'start_focus') {
        const t = st.data.tasks.find((x) => x.id === i.task_id);
        startFocus({ taskId: t?.id, title: String(i.title || t?.title || 'Focus'), minutes: Math.max(5, Math.min(90, Number(i.minutes) || 25)) });
        useUI.getState().setTab('focus');
      } else if (a.name === 'just_start' && i.what) {
        useUI.getState().open({ kind: 'just', text: String(i.what) });
      } else if (a.name === 'set_energy' && ['high', 'normal', 'low', 'overwhelmed', 'scattered'].includes(i.energy)) {
        st.mutate((d) => {
          const c = d.checkins.find((x) => x.date === dayKey());
          if (c) c.energy = i.energy as Energy;
          else d.checkins.push({ date: dayKey(), energy: i.energy, availableMin: 120, ts: Date.now() });
        });
        if (i.energy === 'overwhelmed') useUI.getState().setOverwhelm(true);
      } else if (a.name === 'add_note' && (i.title || i.body) && st.data.notes.length < 500) {
        const now = Date.now();
        const kind = ['subject', 'meeting', 'work', 'personal', 'other'].includes(i.kind) ? i.kind : 'other';
        st.mutate((d) => {
          d.notes.push({ id: uid(), title: String(i.title || '').slice(0, 140), body: String(i.body || '').slice(0, 20000), category: String(i.category || '').trim().slice(0, 40), kind, pinned: false, createdAt: now, updatedAt: now });
        });
        done.push('📝 ' + String(i.title || 'Note'));
      }
    } catch {
      // a malformed action is skipped; the rest still run
    }
  }
  return done;
}
