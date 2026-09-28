import { ChevronLeft, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import styles from '../Pages.module.css';

import { Artwork } from './Artwork';

/** "‹ Back", shown on pages there is a way back from. */
export function BackButton({ onBack }: { onBack?: (() => void) | undefined }) {
  if (!onBack) return null;
  return (
    <button type="button" className={styles.back} onClick={onBack}>
      <ChevronLeft size={16} /> Back
    </button>
  );
}

/** A page's title, with a line under it and buttons beside it. */
export function PageHeader({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle?: string | undefined;
  onBack?: (() => void) | undefined;
  children?: ReactNode;
}) {
  return (
    <>
      <BackButton onBack={onBack} />
      <header className={styles.contentHeader}>
        <div>
          <h1>{title}</h1>
          {subtitle && <span>{subtitle}</span>}
        </div>
        {children && <div className={styles.headerButtons}>{children}</div>}
      </header>
    </>
  );
}

/** A heading within a page, with an optional "See All". */
export function SectionHead({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className={styles.sectionHead}>
      <h2>{title}</h2>
      {action && onAction && (
        <button type="button" className={styles.linkButton} onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

/** What a page shows when it has nothing in it. */
export function Empty({
  icon: Icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <Icon size={44} strokeWidth={1.4} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {actions && <div className={styles.headerButtons}>{actions}</div>}
    </div>
  );
}

/** A show's square artwork with its name, for grids and shelves. */
export function ShowTile({
  title,
  subtitle,
  artwork,
  badge,
  progress,
  onOpen,
  onContextMenu,
}: {
  title: string;
  subtitle?: string | undefined;
  artwork?: string | undefined;
  badge?: number | undefined;
  /** How far into it, 0–1, for "continue listening". */
  progress?: number | undefined;
  onOpen: () => void;
  onContextMenu?: (event: React.MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      className={styles.tile}
      title={title}
      onClick={onOpen}
      onContextMenu={
        onContextMenu &&
        ((event) => {
          event.preventDefault();
          onContextMenu(event);
        })
      }
    >
      <Artwork src={artwork} name={title} size={132} />
      {badge ? (
        <span className={styles.badge} aria-label={`${badge} new`}>
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
      <strong>{title}</strong>
      {subtitle && <span>{subtitle}</span>}
      {progress !== undefined && <progress value={progress} max={1} />}
    </button>
  );
}
