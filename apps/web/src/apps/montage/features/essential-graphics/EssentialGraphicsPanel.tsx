/**
 * The Essential Graphics panel, as in Premiere: the selected graphic's
 * layers to pick, add, reorder and delete, and the picked layer's text,
 * shape, alignment and look.
 */
import { useMemo } from 'react';

import { clipTime } from '../../shared/commands/effects';
import { clipLayers, isGraphicClip } from '../../shared/graphics/scene';
import { findClip, getSequence } from '../../shared/model/lookup';
import { sequenceView, useMontage } from '../../shared/store/store';
import styles from './EssentialGraphics.module.css';
import { LayerList } from './LayerList';
import { LayerProperties } from './LayerProperties';

export function EssentialGraphicsPanel() {
  const project = useMontage((s) => s.project);
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const selectedClips = useMontage((s) => s.selectedClips);
  const selectedLayer = useMontage((s) => s.selectedLayer);
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);

  const found = useMemo(() => {
    if (!sequence) return null;
    for (const id of selectedClips) {
      const ref = findClip(sequence, id);
      if (ref && isGraphicClip(project, ref.clip)) return ref;
    }
    return null;
  }, [project, sequence, selectedClips]);

  if (!sequence || !found) {
    return (
      <div className={styles.empty}>
        Select a graphic in the Timeline to edit its layers, or make one with the Type tool (T).
      </div>
    );
  }
  const { clip, track } = found;
  const layers = clipLayers(project, sequence, clip, clipTime(clip, sequence, playhead));
  const picked = selectedLayer?.clipId === clip.id ? selectedLayer : null;
  const layer = layers.find((l) => l.effect.id === picked?.effectId);

  return (
    <div className={styles.panel}>
      <div className={styles.title} title={clip.name}>
        {clip.name}
      </div>
      <LayerList clipId={clip.id} layers={layers} picked={picked} locked={track.locked} />
      {layer ? (
        <LayerProperties
          key={layer.effect.id}
          clipId={clip.id}
          layer={layer}
          locked={track.locked}
        />
      ) : (
        <div className={styles.hint}>Select a layer to edit it.</div>
      )}
    </div>
  );
}
