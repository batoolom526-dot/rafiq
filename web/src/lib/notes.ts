import type { Note } from './types';

/* Which notes Rafiq sees when you ask her something. Only a few, picked by matching words
   (so a question about mitochondria brings your Biology note), plus pinned ones. */
const STOP = new Set('the and for with what how why when this that you your are can about from have will would should could please explain tell give make some into just like then than there their them they was were been being does did done more most also only very much many which who whom where help need want know'.split(' '));
const norm = (s: string) => s.toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const terms = (s: string) => [...new Set(norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w)))];

export function pickNotes(notes: Note[], message: string, max = 3): { note: Note; score: number }[] {
  const ws = terms(message);
  const wantsNotes = /\bnotes?\b|ملاحظ|نوت/i.test(message);
  return notes
    .map((n) => {
      const title = norm(`${n.title} ${n.category}`), body = norm(n.body);
      let score = 0;
      for (const w of ws) score += (title.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0);
      if (n.pinned) score += 0.5;
      if (wantsNotes) score += 0.25 + n.updatedAt / 1e14; // "my notes": newest first
      return { note: n, score };
    })
    .filter((x) => x.score >= 1 || (wantsNotes && x.score > 0))
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}

/** lines for the AI context: titles of all notes (so she knows what exists) + text of the relevant ones */
export function notesContext(notes: Note[], message: string, budget = 3600): string[] {
  if (!notes.length) return [];
  const out = [`notes (${notes.length}): ` + notes.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20).map((n) => `${n.title || 'Untitled'}${n.category ? ' #' + n.category : ''}`).join('; ')];
  const picked = pickNotes(notes, message);
  if (!picked.length) return out;
  const each = Math.floor(budget / picked.length);
  out.push('relevant notes (the user\'s own writing):');
  for (const { note } of picked) out.push(`--- ${note.title || 'Untitled'} [${note.kind}${note.category ? ', ' + note.category : ''}]\n${note.body.slice(0, each)}`);
  return out;
}
