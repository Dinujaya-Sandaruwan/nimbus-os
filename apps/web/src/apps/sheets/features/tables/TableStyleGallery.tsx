import { useState } from 'react';

import { OFFICE_THEME, type OfficeTheme } from '@/components/office/theme';

import { PendingLabel } from './PendingLabel';
import { GALLERY_OPTIONS, type ThumbnailOptions } from './galleryOptions';
import { StyleThumbnail } from './StyleThumbnail';
import { TABLE_STYLE_GROUPS, tableStyleLabel } from './styles';
import styles from './TableStyleGallery.module.css';
import { usePending } from './usePending';

/**
 * The table styles gallery: Light, Medium and Dark thumbnails, then New
 * Table Style… and New PivotTable Style…. Home > Format as Table shows it
 * plain; Table Design's Table Styles passes the table's `selected` style
 * and `options`, which adds None and Clear and draws each thumbnail as
 * the table's options would show it.
 */
export function TableStyleGallery({
  selected,
  options = GALLERY_OPTIONS,
  theme = OFFICE_THEME,
  onPick,
  onNewTableStyle,
  onNewPivotTableStyle,
}: {
  /** The table's style (null for None), for Table Design; undefined for Format as Table. */
  selected?: string | null;
  options?: ThumbnailOptions;
  theme?: OfficeTheme;
  /** Applies a style, or none for null; the gallery closes once it's done. */
  onPick: (name: string | null) => void | Promise<void>;
  onNewTableStyle: () => void;
  onNewPivotTableStyle: () => void;
}) {
  const forTable = selected !== undefined;
  const [picked, setPicked] = useState<string | null>();
  const { busy, showing, run } = usePending();
  const pick = (name: string | null) => {
    if (busy) return;
    setPicked(name);
    run(() => onPick(name));
  };

  const thumb = (name: string | null) => {
    const label = name === null ? 'None' : tableStyleLabel(name);
    return (
      <button
        key={name ?? 'none'}
        type="button"
        className={styles.thumb}
        aria-label={label}
        aria-pressed={forTable ? selected === name : undefined}
        title={label}
        disabled={busy && picked !== name}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => pick(name)}
      >
        <PendingLabel pending={showing && picked === name}>
          <StyleThumbnail name={name} options={options} theme={theme} />
        </PendingLabel>
      </button>
    );
  };

  return (
    <div className={styles.gallery} aria-busy={busy || undefined}>
      <div className={styles.scroll}>
        {TABLE_STYLE_GROUPS.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <div className={styles.heading}>{group.label}</div>
            <div className={styles.grid}>
              {forTable && group.label === 'Light' && thumb(null)}
              {group.names.map(thumb)}
            </div>
          </section>
        ))}
      </div>
      <div className={styles.commands}>
        <button type="button" className={styles.command} onClick={onNewTableStyle}>
          New Table Style…
        </button>
        <button type="button" className={styles.command} onClick={onNewPivotTableStyle}>
          New PivotTable Style…
        </button>
        {forTable && (
          <button
            type="button"
            className={styles.command}
            disabled={busy || selected === null}
            onClick={() => pick(null)}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
