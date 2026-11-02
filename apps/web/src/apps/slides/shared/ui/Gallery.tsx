/** A grid of picture buttons for a drop-down, and the strip of them on a ribbon. */
import type { CSSProperties, ReactNode } from 'react';

import styles from './Gallery.module.css';

export function Gallery({
  columns,
  label,
  children,
}: {
  columns: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className={styles.gallery}
      role="group"
      aria-label={label}
      style={{ '--gallery-columns': columns } as CSSProperties}
    >
      {children}
    </div>
  );
}

export function GallerySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <div className={styles.section}>{title}</div>
      {children}
    </>
  );
}

/** One choice. It keeps the keyboard where it was, as ribbon buttons do. */
export function GalleryTile({
  label,
  selected,
  disabled,
  caption,
  tall,
  onClick,
  children,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  /** Text under the picture. */
  caption?: boolean;
  /** Taller than the ribbon's row of small tiles. */
  tall?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.tile}
      data-tall={tall || undefined}
      title={label}
      aria-label={label}
      aria-pressed={selected ?? undefined}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <span className={styles.picture}>{children}</span>
      {caption && <span className={styles.caption}>{label}</span>}
    </button>
  );
}

/** The row of choices sitting in a ribbon group: scrolls rather than pushing the ribbon wide. */
export function RibbonStrip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.strip} role="group" aria-label={label}>
      {children}
    </div>
  );
}
