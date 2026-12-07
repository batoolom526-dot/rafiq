import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { useT, useUI } from '../lib/ui';
import { uid } from '../lib/util';
import type { Note, NoteKind } from '../lib/types';
import { IBook, IPlus, ITrash } from '../components/Icons';
import { MicButton } from '../components/ui';

export const NOTE_KINDS: NoteKind[] = ['subject', 'meeting', 'work', 'personal', 'other'];
const MAX_BODY = 20000;
const MAX_NOTES = 500;

/** words of a search, matched against title, category and text (any order, any case, Arabic too) */
export function matchNote(n: Note, q: string) {
  const hay = `${n.title}\n${n.category}\n${n.body}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

export function Notes() {
  const t = useT();
  const notes = useApp((s) => s.data.notes);
  const mutate = useApp((s) => s.mutate);
  const setTab = useUI((s) => s.setTab);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<NoteKind | 'all'>('all');
  const [cat, setCat] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const cats = useMemo(() => [...new Set(notes.map((n) => n.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [notes]);
  const shown = notes
    .filter((n) => (kind === 'all' || n.kind === kind) && (!cat || n.category.trim() === cat) && matchNote(n, q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  const create = () => {
    if (notes.length >= MAX_NOTES) return;
    const id = uid();
    const now = Date.now();
    mutate((d) => {
      d.notes.push({ id, title: '', body: '', category: cat, kind: kind === 'all' ? 'subject' : kind, pinned: false, createdAt: now, updatedAt: now });
    });
    setOpenId(id);
  };

  const open = notes.find((n) => n.id === openId);
  if (open) return <Editor note={open} cats={cats} onClose={() => setOpenId(null)} />;

  return (
    <div className="stack xl">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('notes.title')}</h1>
        <button className="btn sm soft" onClick={() => setTab('study')}><IBook /> {t('notes.toStudy')}</button>
      </div>
      <div className="card stack">
        <div className="row nowrap">
          <input id="notes-search" className="input grow" type="search" placeholder={t('notes.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={create} disabled={notes.length >= MAX_NOTES}><IPlus /> {t('notes.new')}</button>
        </div>
        <div className="row wrap notes-filters" role="group" aria-label={t('notes.kind')}>
          <button className="chip" aria-pressed={kind === 'all'} onClick={() => setKind('all')}>{t('notes.all')}</button>
          {NOTE_KINDS.map((k) => (
            <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{t('notes.k.' + k)}</button>
          ))}
        </div>
        {cats.length > 0 && (
          <div className="row wrap notes-filters" role="group" aria-label={t('notes.category')}>
            {cats.map((c) => (
              <button key={c} className="chip soft" aria-pressed={cat === c} onClick={() => setCat(cat === c ? '' : c)}><bdi>#{c}</bdi></button>
            ))}
          </div>
        )}
      </div>

      {!notes.length && <p className="card soft">{t('notes.empty')}</p>}
      {notes.length > 0 && !shown.length && <p className="muted">{t('notes.none')}</p>}
      <div className="notes-grid">
        {shown.map((n) => (
          <button key={n.id} className={'card note-card' + (n.pinned ? ' pinned' : '')} onClick={() => setOpenId(n.id)}>
            <div className="row nowrap" style={{ gap: 6 }}>
              <b className="grow note-title" dir="auto">{n.pinned ? '📌 ' : ''}{n.title || t('notes.untitled')}</b>
            </div>
            <p className="small muted note-snip" dir="auto">{n.body.slice(0, 180) || '…'}</p>
            <p className="tiny muted">
              {t('notes.k.' + n.kind)}{n.category ? <> · <bdi>#{n.category}</bdi></> : null} · <bdi>{new Date(n.updatedAt).toLocaleDateString()}</bdi>
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

function Editor({ note, cats, onClose }: { note: Note; cats: string[]; onClose: () => void }) {
  const t = useT();
  const mutate = useApp((s) => s.mutate);
  const openModal = useUI((s) => s.open);
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [category, setCategory] = useState(note.category);
  const [kind, setKind] = useState<NoteKind>(note.kind);
  const [pinned, setPinned] = useState(note.pinned);
  const latest = useRef({ title, body, category, kind, pinned });
  latest.current = { title, body, category, kind, pinned };

  const save = () => {
    const v = latest.current;
    mutate((d) => {
      const n = d.notes.find((x) => x.id === note.id);
      if (!n) return;
      if (n.title === v.title && n.body === v.body && n.category === v.category && n.kind === v.kind && n.pinned === v.pinned) return;
      Object.assign(n, { title: v.title.slice(0, 140), body: v.body.slice(0, MAX_BODY), category: v.category.trim().slice(0, 40), kind: v.kind, pinned: v.pinned, updatedAt: Date.now() });
    });
  };
  // save a moment after typing stops, and when leaving
  useEffect(() => {
    const id = window.setTimeout(save, 700);
    return () => window.clearTimeout(id);
  }, [title, body, category, kind, pinned]);
  useEffect(() => () => save(), []);

  const close = () => {
    save();
    // an empty new note is not kept
    const v = latest.current;
    if (!v.title.trim() && !v.body.trim()) mutate((d) => { d.notes = d.notes.filter((x) => x.id !== note.id); });
    onClose();
  };
  const remove = () => {
    if (!confirm(t('notes.deleteQ'))) return;
    mutate((d) => { d.notes = d.notes.filter((x) => x.id !== note.id); });
    onClose();
  };

  return (
    <div className="stack lg">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="btn sm ghost" onClick={close}>{t('back')}</button>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm soft" aria-pressed={pinned} onClick={() => setPinned(!pinned)}>📌 {pinned ? t('notes.unpin') : t('notes.pin')}</button>
          <button className="icon-btn" aria-label={t('delete')} onClick={remove}><ITrash /></button>
        </div>
      </div>
      <input id="note-title" dir="auto" className="input note-title-in" placeholder={t('notes.titlePh')} value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} autoFocus={!note.title} />
      <div className="row wrap" style={{ gap: 8 }}>
        <select id="note-kind" className="input" style={{ width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value as NoteKind)} aria-label={t('notes.kind')}>
          {NOTE_KINDS.map((k) => <option key={k} value={k}>{t('notes.k.' + k)}</option>)}
        </select>
        <input id="note-cat" className="input" style={{ flex: '1 1 160px' }} list="note-cats" placeholder={t('notes.catPh')} value={category} maxLength={40} onChange={(e) => setCategory(e.target.value)} aria-label={t('notes.category')} />
        <datalist id="note-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
      </div>
      <textarea id="note-body" dir="auto" className="textarea note-body" placeholder={t('notes.bodyPh')} value={body} maxLength={MAX_BODY} onChange={(e) => setBody(e.target.value)} />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <MicButton onText={(s) => setBody((b) => (b ? b.replace(/\s*$/, '\n') : '') + s)} />
        <span className="tiny muted">{t('notes.saved')}</span>
      </div>
      <button className="btn soft" disabled={!body.trim()} onClick={() => { save(); openModal({ kind: 'chat', text: `${t('notes.askText', { title: title || t('notes.untitled') })}\n\n${body.slice(0, 2500)}` }); }}>
        {t('notes.ask')}
      </button>
    </div>
  );
}
