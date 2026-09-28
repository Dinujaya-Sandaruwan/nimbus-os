/**
 * The Project panel's icon view: a tile per item with a large thumbnail.
 * Moving the pointer across a clip's thumbnail scrubs through it.
 */
import { useState } from 'react';

import { labelColor } from '../../shared/model/labels';
import type { Id, ProjectItem } from '../../shared/model/types';
import { useMontage } from '../../shared/store/store';
import { cellText } from './columns';
import { NameField } from './NameField';
import { ICON_SIZES, useProjectPrefs } from './prefs';
import styles from './Project.module.css';
import { Thumbnail } from './Thumbnail';
import { itemHandlers, type ViewProps } from './views';

/** The part of the media a thumbnail scrubs through, in seconds. */
function scrubRange(item: ProjectItem): { start: number; duration: number } | null {
  if (item.kind !== 'media' || item.info.still || !item.info.hasVideo) return null;
  const start = item.range?.start ?? 0;
  const end = item.range?.end ?? item.info.duration;
  return end > start ? { start, duration: end - start } : null;
}

export function IconView({ rows, offline, selected, dropTarget, events }: ViewProps) {
  const project = useMontage((s) => s.project);
  const width = ICON_SIZES[useProjectPrefs((s) => s.iconSize)] ?? 128;
  const height = Math.round((width * 9) / 16);
  const [scrub, setScrub] = useState<{ id: Id; time: number } | null>(null);

  return (
    <div
      className={styles.icons}
      role="listbox"
      aria-label="Project items"
      aria-multiselectable
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${String(width + 12)}px, 1fr))` }}
    >
      {rows.map(({ item }) => {
        const range = scrubRange(item);
        const isOffline = offline.has(item.id);
        const time = scrub?.id === item.id ? scrub.time : (range?.start ?? 0);
        const duration = item.kind === 'bin' ? '' : cellText(project, item, 'mediaDuration');
        return (
          <div
            key={item.id}
            role="option"
            className={styles.tile}
            aria-selected={selected.has(item.id)}
            data-drop={dropTarget === item.id || undefined}
            data-item-id={item.id}
            {...itemHandlers(item, events)}
          >
            <div
              className={styles.tileThumb}
              onPointerMove={(event) => {
                if (!range || isOffline) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
                setScrub({ id: item.id, time: range.start + fraction * range.duration });
              }}
              onPointerLeave={() => {
                setScrub(null);
              }}
            >
              <Thumbnail
                item={item}
                time={time}
                width={width}
                height={height}
                offline={isOffline}
              />
              {range && scrub?.id === item.id && (
                <span
                  className={styles.scrubLine}
                  style={{ left: `${String(((time - range.start) / range.duration) * 100)}%` }}
                />
              )}
              {duration && !isOffline && <span className={styles.duration}>{duration}</span>}
            </div>
            <div className={styles.tileName}>
              <span className={styles.swatch} style={{ background: labelColor(item.label) }} />
              <NameField item={item} offline={isOffline} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
