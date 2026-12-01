import { useEffect, useRef, useState } from 'react';
import type { Hotspot, SceneCue } from '../../shared/routes/types';

type BarnT = import('../three/barn').Barn;

/** React wrapper for the 3D goshala. three.js loads lazily so the home screen stays light. */
export function Barn3D({
  species,
  colour,
  cue,
  label,
  pick,
  vr = true,
  tag,
}: {
  species: 'cow' | 'buffalo';
  colour: string;
  cue: SceneCue;
  label: string;
  pick?: { ids: Hotspot[]; onPick: (h: Hotspot | null) => void };
  vr?: boolean;
  tag?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const barn = useRef<BarnT | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    import('../three/barn')
      .then(({ Barn }) => {
        if (!alive || !host.current) return;
        try {
          barn.current = new Barn(host.current, { species, colour, vr });
          setReady(true);
        } catch {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));
    return () => {
      alive = false;
      barn.current?.dispose();
      barn.current = null;
    };
    // Built once per mount; animal and cue changes are pushed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready) barn.current?.setAnimal(species, colour);
  }, [species, colour, ready]);

  useEffect(() => {
    if (!ready || !barn.current) return;
    barn.current.setLabel(label);
    barn.current.applyCue(cue);
  }, [cue, label, ready]);

  useEffect(() => {
    if (ready && pick && barn.current) barn.current.enablePicking(pick.ids, pick.onPick);
  }, [pick, ready]);

  return (
    <div className="stage" ref={host}>
      {tag && <span className="pill yellow stage-tag">{tag}</span>}
      <div className="stage-actions">
        <button type="button" className="chip-btn" onClick={() => barn.current?.recentre()} aria-label="Recentre">
          🎯
        </button>
      </div>
      {!ready && !failed && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <span className="doodle" style={{ fontSize: 22 }}>गौशाला सज रही है… 🐄</span>
        </div>
      )}
      {failed && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 20, textAlign: 'center' }}>
          <span>3D is not available on this phone. The voice directions still work.</span>
        </div>
      )}
    </div>
  );
}
