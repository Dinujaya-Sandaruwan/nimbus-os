/**
 * The Layers panel: the active layer's blending, opacity and locks, the
 * layer stack top first, and buttons for new layers, groups, masks,
 * adjustments, styles and deleting.
 */
import {
  Brush,
  Contrast,
  Folder,
  Grid2x2,
  Move,
  RectangleHorizontal,
  SquarePlus,
  Trash2,
} from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import {
  addMask,
  deleteActive,
  layerMenu,
  newAdjustmentLayer,
  newLayer,
} from '../../commands/layer';
import { adjustmentEntries } from '../../commands/image';
import { toMenuBar, type StudioEntry } from '../../commands/shortcuts';
import { BLEND_MODE_GROUPS, type BlendMode } from '../../engine/blend';
import type { Layer, LayerLocks } from '../../engine/document';
import { activeLayer, useStudio } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { ChoiceField, Columns, NumberField } from '../dialogs/fields';
import {
  canStyle,
  dropLayer,
  editLayer,
  layerRows,
  newGroup,
  renameLayer,
  selectLayer,
  setLock,
  setVisible,
  soloLayer,
  toggleExpanded,
} from './layer-actions';
import { LayerRow } from './LayerRow';
import styles from './Panels.module.css';

const PASS_THROUGH = 'pass-through';
const MODES = BLEND_MODE_GROUPS.flat().map(({ mode, label }) => ({ value: mode, label }));
const GROUP_MODES = [{ value: PASS_THROUGH, label: 'Pass Through' }, ...MODES];

function menuAt(event: MouseEvent, entries: StudioEntry[]): void {
  const [menu] = toMenuBar([{ label: '', entries }]);
  if (menu) openContextMenu(event, menu.entries);
}

const LOCKS: { key: keyof LayerLocks; label: string; icon: ReactNode }[] = [
  { key: 'transparency', label: 'Lock transparent pixels', icon: <Grid2x2 size={13} /> },
  { key: 'pixels', label: 'Lock image pixels', icon: <Brush size={13} /> },
  { key: 'position', label: 'Lock position', icon: <Move size={13} /> },
];

function Blending({ api, layer }: { api: ToolApi; layer: Layer | null }) {
  const group = layer?.kind === 'group';
  const mode = group && layer.passThrough ? PASS_THROUGH : (layer?.blendMode ?? 'normal');
  return (
    <div className={styles.layerControls}>
      <ChoiceField
        label="Mode"
        value={mode}
        options={group ? GROUP_MODES : MODES}
        onChange={(value) => {
          if (!layer) return;
          editLayer(api, layer.id, 'Blending Change', (l) =>
            l.kind === 'group'
              ? value === PASS_THROUGH
                ? { ...l, passThrough: true }
                : { ...l, passThrough: false, blendMode: value as BlendMode }
              : { ...l, blendMode: value as BlendMode },
          );
        }}
      />
      <Columns>
        <NumberField
          label="Opacity"
          value={Math.round((layer?.opacity ?? 1) * 100)}
          min={0}
          max={100}
          unit="%"
          noSlider
          disabled={!layer}
          onChange={(v) =>
            layer &&
            editLayer(api, layer.id, 'Opacity Change', (l) => ({ ...l, opacity: v / 100 }), true)
          }
        />
        <NumberField
          label="Fill"
          value={Math.round((layer?.fillOpacity ?? 1) * 100)}
          min={0}
          max={100}
          unit="%"
          noSlider
          disabled={!canStyle(layer)}
          onChange={(v) =>
            layer &&
            editLayer(
              api,
              layer.id,
              'Fill Opacity Change',
              (l) => ({ ...l, fillOpacity: v / 100 }),
              true,
            )
          }
        />
      </Columns>
      <div className={styles.locks}>
        <span className={styles.locksLabel}>Lock</span>
        {LOCKS.map(({ key, label, icon }) => (
          <button
            key={key}
            type="button"
            className={styles.iconButton}
            aria-label={label}
            title={label}
            aria-pressed={layer?.locks[key] ?? false}
            disabled={!layer}
            onClick={() => layer && setLock(api, layer.id, key, !layer.locks[key])}
          >
            {icon}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LayersPanel({ api }: { api: ToolApi }) {
  const layers = useStudio((s) => s.doc.layers);
  const activeId = useStudio((s) => s.doc.activeId);
  const width = useStudio((s) => s.doc.width);
  const height = useStudio((s) => s.doc.height);
  const editMask = useStudio((s) => s.editMask);
  const selection = useStudio((s) => s.doc.selection !== null);
  const layer = useStudio(activeLayer);
  const rows = layerRows(layers);

  const openStyle = (target: Layer | null) => {
    if (canStyle(target) && target) {
      api.store.getState().set({ dialog: { kind: 'layer-style', layerId: target.id } });
    }
  };

  return (
    <div className={styles.layers}>
      <Blending api={api} layer={layer} />
      <div className={styles.layerList} role="listbox" aria-label="Layers">
        {rows.map(({ layer: row, depth }) => (
          <LayerRow
            key={row.id}
            layer={row}
            depth={depth}
            active={row.id === activeId}
            editingMask={editMask}
            docWidth={width}
            docHeight={height}
            onSelect={(mask) => selectLayer(api, row.id, mask)}
            onVisible={(visible, solo) =>
              solo ? soloLayer(api, row.id) : setVisible(api, row.id, visible)
            }
            onToggleGroup={() => toggleExpanded(api, row.id)}
            onRename={(name) => renameLayer(api, row.id, name)}
            onOpenStyle={() => openStyle(row)}
            onMenu={(event) => menuAt(event, layerMenu(api, api.store.getState()).entries)}
            onDrop={(id, spot) => dropLayer(api, id, row.id, spot)}
          />
        ))}
      </div>
      <div className={styles.panelFooter}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Add a layer style"
          title="Add a layer style"
          disabled={!canStyle(layer)}
          onClick={() => openStyle(layer)}
        >
          <span className={styles.fx}>fx</span>
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Add a layer mask"
          title="Add a layer mask"
          disabled={!layer || !!layer.mask}
          onClick={() => addMask(api, selection ? 'reveal-selection' : 'reveal-all')}
        >
          <RectangleHorizontal size={14} />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="New adjustment layer"
          title="New fill or adjustment layer"
          onClick={(event) =>
            menuAt(
              event,
              adjustmentEntries(api, (kind) => newAdjustmentLayer(api, kind)).filter(
                (entry) => !('label' in entry) || entry.label !== 'Equalize',
              ),
            )
          }
        >
          <Contrast size={14} />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="New group"
          title="New group"
          onClick={() => newGroup(api)}
        >
          <Folder size={14} />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="New layer"
          title="New layer (⌃⇧N)"
          onClick={() => newLayer(api)}
        >
          <SquarePlus size={14} />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Delete layer"
          title="Delete layer"
          disabled={!layer}
          onClick={() => deleteActive(api)}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
