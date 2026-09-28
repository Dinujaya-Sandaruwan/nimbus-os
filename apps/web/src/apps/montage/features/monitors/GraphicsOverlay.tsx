/**
 * Over the Program monitor's picture: boxes around the selected graphic's
 * layers, and the Type tool, which types new text where it's clicked or
 * edits the text clicked on, in a field lined up with the text drawn.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { EDIT_TEXT, NEW_TEXT, newTextLayer, typeText } from '../../shared/commands/graphics';
import {
  findLayer,
  graphicsAt,
  layerAt,
  layerToSequence,
  selectedGraphic,
  textPreview,
  type LayerRef,
} from '../../shared/graphics/scene';
import type { Values } from '../../shared/effects/types';
import type { Sequence } from '../../shared/model/types';
import { multiply, type Matrix } from '../../shared/render/layers';
import { useMontage, useMontageStore } from '../../shared/store/store';
import styles from './Monitor.module.css';
import { TypeField } from './TypeField';

interface Editing {
  /** Which click started it, so the field keeps its caret as the layer is made. */
  id: number;
  /** The layer typed into; null until the first letter makes it. */
  ref: LayerRef | null;
  /** Where a new layer goes, in sequence pixels. */
  at: [number, number];
  /** The History step the typing makes, and whether it's been made yet. */
  label: string;
  started: boolean;
  /** Whether the graphic is new, so it's named after what's typed. */
  rename: boolean;
}

/** The picture's width on screen, which sequence pixels are scaled to. */
function useWidth(element: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      setWidth(node.clientWidth);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return width;
}

export function GraphicsOverlay({ sequence }: { sequence: Sequence }) {
  const store = useMontageStore();
  const tool = useMontage((s) => s.tool);
  const project = useMontage((s) => s.project);
  const playhead = useMontage((s) => s.views[sequence.id]?.playhead ?? 0);
  const playing = useMontage((s) => s.playback?.monitor === 'program');
  const selectedClips = useMontage((s) => s.selectedClips);
  const selectedLayer = useMontage((s) => s.selectedLayer);
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root);
  const [session, setEditing] = useState<Editing | null>(null);
  const clicks = useRef(0);
  const typing = tool === 'type' && !playing;
  // Leaving the Type tool, or playing, ends the typing.
  const editing = typing ? session : null;

  const graphics = useMemo(
    () => (playing ? [] : graphicsAt(project, sequence, playhead)),
    [playing, project, sequence, playhead],
  );

  const k = width / sequence.width;
  const screen: Matrix = [k, 0, 0, k, 0, 0];
  const selected = selectedGraphic(graphics, selectedClips);

  let field: { values: Values; matrix: Matrix } | null = null;
  if (editing?.ref) {
    const found = findLayer(graphics, editing.ref);
    if (found)
      field = { values: found.layer.values, matrix: layerToSequence(found.graphic, found.layer) };
  } else if (editing) {
    field = textPreview(selected, sequence, editing.at);
  }

  const type = (text: string) => {
    if (!editing) return;
    if (!editing.ref) {
      const ref = newTextLayer(store, editing.at, text);
      if (ref) setEditing({ ...editing, ref, started: true });
      return;
    }
    typeText(store, editing.ref, text, {
      label: editing.label,
      amend: editing.started,
      rename: editing.rename,
    });
    if (!editing.started) setEditing({ ...editing, started: true });
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!typing || event.button !== 0) return;
    // Keeps the field from losing focus to the overlay; the new one takes it.
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const at: [number, number] = [
      ((event.clientX - rect.left) / rect.width) * sequence.width,
      ((event.clientY - rect.top) / rect.height) * sequence.height,
    ];
    const hit = layerAt(graphics, at, 'graphic-text');
    const id = ++clicks.current;
    if (hit) {
      store.getState().set({ selectedClips: [hit.clipId], selectedLayer: hit });
      setEditing({ id, ref: hit, at, label: EDIT_TEXT, started: false, rename: false });
    } else {
      setEditing({ id, ref: null, at, label: NEW_TEXT, started: false, rename: true });
    }
  };

  const boxed = tool === 'selection' || tool === 'type' ? (selected?.layers ?? []) : [];
  const picked = selectedLayer?.clipId === selected?.clip.id ? selectedLayer?.effectId : undefined;

  return (
    <div
      ref={root}
      className={styles.graphics}
      data-typing={typing || undefined}
      onPointerDown={onPointerDown}
    >
      {boxed.length > 0 && (
        <svg
          className={styles.layerBoxes}
          viewBox={`0 0 ${String(sequence.width)} ${String(sequence.height)}`}
          preserveAspectRatio="none"
        >
          {boxed.map((layer) => (
            <polygon
              key={layer.effect.id}
              points={layer.corners.map((p) => p.join(',')).join(' ')}
              data-picked={layer.effect.id === picked || undefined}
            />
          ))}
        </svg>
      )}
      {field && width > 0 && (
        <TypeField
          key={editing?.id}
          values={field.values}
          matrix={multiply(screen, field.matrix)}
          onType={type}
          onDone={() => {
            // A click elsewhere may already have started the next one.
            const done = editing?.id;
            setEditing((current) => (current?.id === done ? null : current));
          }}
        />
      )}
    </div>
  );
}
