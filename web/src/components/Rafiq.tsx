import { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { cropSheet, resolveSheetUrl } from '../lib/character';
import type { Pose } from '../lib/types';
import { useT } from '../lib/ui';

/* Shown until a personal character is added: two dots and a mood line, drawn not emoji'd. */
function Face({ pose }: { pose: Pose }) {
  const closed = pose === 'sleep' || pose === 'calm';
  const mouth = pose === 'laugh' || pose === 'cheer' ? 'M8 15 Q12 19.5 16 15' : pose === 'think' ? 'M9 16 H15' : pose === 'eat' ? 'M10.5 15.5 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0' : 'M8.5 15.5 Q12 18 15.5 15.5';
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      {closed ? <><path d="M7.5 10.5 Q9 11.6 10.5 10.5" /><path d="M13.5 10.5 Q15 11.6 16.5 10.5" /></> : <><circle cx="9" cy="10" r="1.1" fill="var(--muted)" stroke="none" /><circle cx="15" cy="10" r="1.1" fill="var(--muted)" stroke="none" /></>}
      <path d={mouth} />
    </svg>
  );
}

export function usePoses() {
  const url = useApp((s) => s.data.character.sheetUrl);
  const [poses, setPoses] = useState<Record<Pose, string> | null>(null);
  useEffect(() => {
    let live = true;
    setPoses(null);
    (async () => {
      const src = await resolveSheetUrl(url);
      if (!src) return;
      try {
        const p = await cropSheet(src);
        if (live) setPoses(p);
      } catch {}
    })();
    return () => {
      live = false;
    };
  }, [url]);
  return poses;
}

/** The personal companion, cross-fading between moods with a gentle breathing motion. */
export function Rafiq({ pose, size = 64, stage = false, square = false }: { pose: Pose; size?: number; stage?: boolean; square?: boolean }) {
  const poses = usePoses();
  const t = useT();
  const owned = useApp((s) => s.data.rewards.owned);
  const frame = owned.includes('frame-halo') ? 'frame-halo' : owned.includes('frame-gold') ? 'frame-gold' : '';
  const [shown, setShown] = useState(pose);
  const [prev, setPrev] = useState<Pose | null>(null);
  useEffect(() => {
    if (pose === shown) return;
    setPrev(shown);
    setShown(pose);
    const id = setTimeout(() => setPrev(null), 650);
    return () => clearTimeout(id);
  }, [pose]);

  const style = stage ? undefined : { width: size, height: size };
  return (
    <div className={`rafiq ${stage ? 'rafiq-stage' : ''} ${square ? 'square' : ''} ${frame}`} style={style} title={t('pose.' + pose)} aria-label={t('pose.' + pose)} role="img">
      {poses ? (
        <div className="breathe" style={{ position: 'absolute', inset: 0 }}>
          {prev && <img src={poses[prev]} alt="" style={{ opacity: 0 }} />}
          <img key={shown} src={poses[shown]} alt="" style={{ animation: 'fade .6s ease' }} />
        </div>
      ) : (
        <span className="fallback"><Face pose={pose} /></span>
      )}
    </div>
  );
}
