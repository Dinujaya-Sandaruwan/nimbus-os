/**
 * The Lumetri Scopes panel: the Program monitor's picture measured as a
 * vectorscope, histogram, RGB parade and waveforms, following the playhead
 * and playback. Choose which scopes show from the bar along the top.
 */
import { useEffect, useRef, useState } from 'react';

import { programFeed, type FrameSample } from '../../shared/render/program-feed';
import { useMontageStore } from '../../shared/store/store';
import styles from './LumetriScopes.module.css';
import { drawScope, SCOPES, type ScopeKind } from './paint';

function Scope({ kind, sample }: { kind: ScopeKind; sample: FrameSample }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = SCOPES.find((s) => s.kind === kind)?.label ?? kind;
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawScope(ctx, kind, sample);
  }, [kind, sample]);
  return (
    <figure className={styles.scope}>
      <canvas ref={canvas} className={styles.canvas} role="img" aria-label={label} />
      <figcaption className={styles.caption}>{label}</figcaption>
    </figure>
  );
}

export function LumetriScopesPanel() {
  const store = useMontageStore();
  const [sample, setSample] = useState<FrameSample | null>(null);
  const [shown, setShown] = useState<ReadonlySet<ScopeKind>>(
    () => new Set<ScopeKind>(['vectorscope', 'parade']),
  );
  useEffect(() => programFeed(store).subscribe(setSample), [store]);

  const toggle = (kind: ScopeKind) => {
    setShown((current) => {
      const next = new Set(current);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });
  };

  return (
    <div className={styles.panel}>
      <div className={styles.bar} role="toolbar" aria-label="Scopes">
        {SCOPES.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            className={styles.chip}
            aria-pressed={shown.has(kind)}
            onClick={() => {
              toggle(kind);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!sample ? (
        <div className={styles.empty}>Nothing in the Program monitor to measure.</div>
      ) : shown.size === 0 ? (
        <div className={styles.empty}>Choose a scope above.</div>
      ) : (
        <div className={styles.scopes}>
          {SCOPES.filter((s) => shown.has(s.kind)).map(({ kind }) => (
            <Scope key={kind} kind={kind} sample={sample} />
          ))}
        </div>
      )}
    </div>
  );
}
