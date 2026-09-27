/**
 * One layer in the Layers panel: visibility, thumbnails, name, and
 * badges for clipping, effects and locks. Rows drag to reorder.
 */
import { ChevronDown, ChevronRight, CornerLeftDown, Eye, EyeOff, Lock } from 'lucide-react';
import { useState, type DragEvent } from 'react';

import type { Layer } from '../../engine/document';
import { hasEffects } from '../../engine/effects';
import { LayerThumbnail, MaskThumbnail } from './LayerThumbnail';
import type { DropSpot } from './layer-actions';
import styles from './Layers.module.css';

/** The drag data type, so other drags are ignored. */
export const LAYER_DRAG = 'application/x-studio-layer';

interface Props {
  layer: Layer;
  depth: number;
  active: boolean;
  editingMask: boolean;
  docWidth: number;
  docHeight: number;
  onSelect: (mask: boolean) => void;
  onVisible: (visible: boolean, solo: boolean) => void;
  onToggleGroup: () => void;
  onRename: (name: string) => void;
  onOpenStyle: () => void;
  onMenu: (event: React.MouseEvent) => void;
  onDrop: (id: string, spot: DropSpot) => void;
}

function spotAt(event: DragEvent<HTMLElement>, group: boolean): DropSpot {
  const box = event.currentTarget.getBoundingClientRect();
  const f = box.height > 0 ? (event.clientY - box.top) / box.height : 0;
  if (group && f > 0.3 && f < 0.7) return 'inside';
  return f < 0.5 ? 'above' : 'below';
}

export function LayerRow({
  layer,
  depth,
  active,
  editingMask,
  docWidth,
  docHeight,
  onSelect,
  onVisible,
  onToggleGroup,
  onRename,
  onOpenStyle,
  onMenu,
  onDrop,
}: Props) {
  const [renaming, setRenaming] = useState(false);
  const [spot, setSpot] = useState<DropSpot | null>(null);
  const group = layer.kind === 'group';
  const locked = layer.locks.pixels || layer.locks.position || layer.locks.transparency;

  return (
    <div
      className={styles.layerRow}
      role="option"
      aria-selected={active}
      aria-label={layer.name}
      data-drop={spot ?? undefined}
      draggable={!renaming}
      style={{ paddingLeft: 4 + depth * 14 }}
      onClick={() => onSelect(false)}
      onDoubleClick={onOpenStyle}
      onContextMenu={(event) => {
        onSelect(false);
        onMenu(event);
      }}
      onDragStart={(event) => {
        event.dataTransfer.setData(LAYER_DRAG, layer.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(LAYER_DRAG)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setSpot(spotAt(event, group));
      }}
      onDragLeave={() => setSpot(null)}
      onDrop={(event) => {
        const id = event.dataTransfer.getData(LAYER_DRAG);
        const where = spotAt(event, group);
        setSpot(null);
        if (!id) return;
        event.preventDefault();
        onDrop(id, where);
      }}
    >
      <button
        type="button"
        className={styles.eye}
        aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
        aria-pressed={layer.visible}
        title="Show or hide (Alt-click to show only this layer)"
        onClick={(event) => {
          event.stopPropagation();
          onVisible(!layer.visible, event.altKey);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
      {group ? (
        <button
          type="button"
          className={styles.disclosure}
          aria-label={layer.expanded ? 'Collapse group' : 'Expand group'}
          onClick={(event) => {
            event.stopPropagation();
            onToggleGroup();
          }}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          {layer.expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      ) : (
        <span className={styles.disclosure} aria-hidden>
          {layer.clipped && <CornerLeftDown size={12} />}
        </span>
      )}
      <span
        className={styles.thumbSlot}
        data-target={active && !editingMask ? true : undefined}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(false);
        }}
      >
        <LayerThumbnail layer={layer} docWidth={docWidth} docHeight={docHeight} />
      </span>
      {layer.mask && (
        <span
          className={styles.thumbSlot}
          data-target={active && editingMask ? true : undefined}
          title="Layer mask"
          onClick={(event) => {
            event.stopPropagation();
            onSelect(true);
          }}
        >
          <MaskThumbnail mask={layer.mask} docWidth={docWidth} docHeight={docHeight} />
        </span>
      )}
      {renaming ? (
        <input
          className={styles.rename}
          aria-label="Layer name"
          defaultValue={layer.name}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onBlur={(event) => {
            onRename(event.currentTarget.value);
            setRenaming(false);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') setRenaming(false);
          }}
        />
      ) : (
        <span
          className={styles.layerName}
          data-hidden={!layer.visible || undefined}
          onDoubleClick={(event) => {
            event.stopPropagation();
            setRenaming(true);
          }}
        >
          {layer.name}
        </span>
      )}
      {hasEffects(layer.effects) && (
        <span className={styles.badge} title="Layer effects">
          fx
        </span>
      )}
      {locked && <Lock size={11} className={styles.lockBadge} aria-label="Locked" />}
    </div>
  );
}
