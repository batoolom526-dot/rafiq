import { useApp } from '../lib/store';
import { useT, useUI } from '../lib/ui';
import { nextIn, readiness } from '../lib/guide';
import type { Next } from '../lib/guide';
import { dayKey } from '../lib/util';
import { NewSubject, nextLabel } from '../screens/Study';

const TAB_FOR: Record<Next['kind'], string> = { materials: 'materials', build: 'guide', section: 'guide', level: 'quest', cards: 'practice', quiz: 'guide', done: 'guide' };

/** Opens a subject on the right tab. */
export function openSubject(id: string, tab?: string) {
  sessionStorage.setItem('rafiq-open-subject', id);
  if (tab) sessionStorage.setItem('rafiq-sub-tab', tab);
  useUI.getState().setTab('study');
}

/** The top of Today: where to begin (new user) or the one next study step. */
export function NextStep() {
  const t = useT();
  const notebooks = useApp((s) => s.data.notebooks);
  const today = dayKey();

  if (!notebooks.length) {
    return (
      <section className="next-step start" aria-label={t('next.startHere')}>
        <NewSubject first onMade={(id) => openSubject(id, 'materials')} />
      </section>
    );
  }

  const ranked = notebooks
    .map((n) => ({ n, nx: nextIn(n, today) }))
    .sort((a, b) => Number(a.nx.kind === 'done') - Number(b.nx.kind === 'done') || b.n.updatedAt - a.n.updatedAt);
  const { n, nx } = ranked[0];
  const ready = readiness(n.studyGuide, n.guideProgress);
  const others = ranked.slice(1, 3).filter((x) => x.nx.kind !== 'done');

  return (
    <section className="next-step" aria-label={t('next.title')}>
      <p className="eyebrow">{t('next.title')}</p>
      <div className="next-main">
        <div className="grow">
          <h2 dir="auto">{nextLabel(t, nx)}</h2>
          <p className="muted small" dir="auto">{n.title}{n.studyGuide ? ' · ' + t('sub.ready', { n: ready }) : ''}</p>
        </div>
        <button className="btn" id="next-go" onClick={() => openSubject(n.id, TAB_FOR[nx.kind])}>{t(nx.kind === 'done' ? 'next.open' : 'next.go')}</button>
      </div>
      {n.studyGuide && <span className="mini-meter"><i style={{ width: ready + '%' }} /></span>}
      {others.length > 0 && (
        <div className="next-others">
          {others.map(({ n: o, nx: ox }) => (
            <button key={o.id} className="btn link sm" onClick={() => openSubject(o.id, TAB_FOR[ox.kind])} dir="auto">{o.title}: {nextLabel(t, ox)}</button>
          ))}
        </div>
      )}
    </section>
  );
}
