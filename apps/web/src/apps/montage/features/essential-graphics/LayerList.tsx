/**
 * Essential Graphics' layer list: a graphic's text and shapes, front
 * first, to pick, show or hide, reorder, add to and delete from.
 */
import {
  ChevronDown,
  ChevronUp,
  Circle,
  Eye,
  EyeOff,
  PenTool,
  RectangleHorizontal,
  Trash2,
  Type,
} from 'lucide-react';

import { addLayerTo, deleteLayer, moveLayer, showLayer } from '../../shared/commands/graphics';
import { str } from '../../shared/effects/types';
import type { GraphicLayer, LayerRef } from '../../shared/graphics/scene';
import type { Id } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import styles from './EssentialGraphics.module.css';

/** What a layer is called in the list: its text's first line, or its shape. */
function layerName(layer: GraphicLayer): string {
  if (layer.type !== 'graphic-text') {
    const shape = str(layer.values, 'shape', 'rectangle');
    return shape === 'ellipse' ? 'Ellipse' : shape === 'path' ? 'Path' : 'Rectangle';
  }
  const first = str(layer.values, 'text').split('\n')[0]?.trim() ?? '';
  return first === '' ? 'Text' : first;
}

function LayerIcon({ layer }: { layer: GraphicLayer }) {
  if (layer.type === 'graphic-text') return <Type size={12} />;
  const shape = str(layer.values, 'shape');
  if (shape === 'path') return <PenTool size={12} />;
  return shape === 'ellipse' ? <Circle size={12} /> : <RectangleHorizontal size={12} />;
}

interface Props {
  clipId: Id;
  /** Bottom first, as they're drawn. */
  layers: readonly GraphicLayer[];
  picked: LayerRef | null;
  locked: boolean;
}

export function LayerList({ clipId, layers, picked, locked }: Props) {
  const store = useMontageStore();
  const pickedAt = layers.findIndex((l) => l.effect.id === picked?.effectId);
  const ref = pickedAt >= 0 ? picked : null;
  const pick = (effectId: Id) => {
    store.getState().set({ selectedClips: [clipId], selectedLayer: { clipId, effectId } });
  };

  return (
    <section className={styles.layers} aria-label="Layers">
      <div className={styles.toolbar}>
        <button
          type="button"
          title="New Text Layer"
          disabled={locked}
          onClick={() => {
            addLayerTo(store, clipId, { type: 'graphic-text' });
          }}
        >
          <Type size={13} />
        </button>
        <button
          type="button"
          title="New Rectangle"
          disabled={locked}
          onClick={() => {
            addLayerTo(store, clipId, { type: 'graphic-shape', values: { shape: 'rectangle' } });
          }}
        >
          <RectangleHorizontal size={13} />
        </button>
        <button
          type="button"
          title="New Ellipse"
          disabled={locked}
          onClick={() => {
            addLayerTo(store, clipId, {
              type: 'graphic-shape',
              values: { shape: 'ellipse', width: 200 },
            });
          }}
        >
          <Circle size={13} />
        </button>
        <span className={styles.spacer} />
        <button
          type="button"
          title="Bring Forward"
          disabled={locked || !ref || pickedAt === layers.length - 1}
          onClick={() => {
            if (ref) moveLayer(store, ref, 1);
          }}
        >
          <ChevronUp size={13} />
        </button>
        <button
          type="button"
          title="Send Backward"
          disabled={locked || !ref || pickedAt === 0}
          onClick={() => {
            if (ref) moveLayer(store, ref, -1);
          }}
        >
          <ChevronDown size={13} />
        </button>
        <button
          type="button"
          title="Delete Layer"
          disabled={locked || !ref}
          onClick={() => {
            if (ref) deleteLayer(store, ref);
          }}
        >
          <Trash2 size={13} />
        </button>
      </div>
      <ul
        className={styles.list}
        role="listbox"
        aria-label="Layers"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Delete' || event.key === 'Backspace') {
            if (!ref || locked) return;
            event.preventDefault();
            event.stopPropagation();
            deleteLayer(store, ref);
            return;
          }
          const by = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
          const next = layers[pickedAt < 0 ? layers.length - 1 : pickedAt + by];
          if (!by || !next) return;
          event.preventDefault();
          pick(next.effect.id);
        }}
      >
        {[...layers].reverse().map((layer) => (
          <li
            key={layer.effect.id}
            role="option"
            className={styles.layer}
            aria-selected={layer.effect.id === ref?.effectId}
            data-hidden={!layer.effect.enabled || undefined}
            onPointerDown={() => {
              pick(layer.effect.id);
            }}
          >
            <button
              type="button"
              className={styles.eye}
              title={layer.effect.enabled ? 'Hide Layer' : 'Show Layer'}
              disabled={locked}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
              onClick={() => {
                showLayer(store, { clipId, effectId: layer.effect.id }, !layer.effect.enabled);
              }}
            >
              {layer.effect.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
            <LayerIcon layer={layer} />
            <span className={styles.layerName}>{layerName(layer)}</span>
          </li>
        ))}
        {!layers.length && <li className={styles.none}>No layers</li>}
      </ul>
    </section>
  );
}
