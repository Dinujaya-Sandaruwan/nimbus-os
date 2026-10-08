import { FileSpreadsheet, Pin, PinOff, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { fs } from '@/system/fs';
import { basename, dirname, displayPath } from '@/system/fs/paths';

import styles from './Backstage.module.css';
import { useFileContext } from './context';
import { newFromTemplate, newWorkbook, openPath } from './open';
import { sortedRecent, useRecentFiles, type RecentFile } from './recent';
import { Spinner } from './Spinner';
import { TEMPLATES, type Template } from './templates';
import { usePending } from './usePending';

/** The pieces File's pages are built from: the rail's buttons, new-workbook tiles and recent files. */

const when = (time: number) =>
  new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function RailButton({
  icon,
  label,
  current,
  busy,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  current?: boolean;
  /** Shows a spinner in place of the icon, and ignores clicks, while its command runs. */
  busy?: { busy: boolean; spinning: boolean };
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.railButton}
      aria-current={current ? 'page' : undefined}
      aria-busy={busy?.busy || undefined}
      onClick={() => {
        if (!busy?.busy) onClick();
      }}
    >
      <span className={styles.railIcon}>{busy?.spinning ? <Spinner size={14} /> : icon}</span>
      <span>{label}</span>
    </button>
  );
}

/** A sheet drawn small: a header row in the template's colour over a few rules. */
function Thumbnail({ accent }: { accent?: string }) {
  return (
    <span className={styles.thumbnail} aria-hidden="true">
      {accent && (
        <>
          <span className={styles.thumbTitle} style={{ background: accent }} />
          <span className={styles.thumbHead} style={{ background: accent }} />
          <span className={styles.thumbRows} />
        </>
      )}
    </span>
  );
}

function Tile({ name, accent, onOpen }: { name: string; accent?: string; onOpen: () => void }) {
  return (
    <button type="button" className={styles.template} onClick={onOpen}>
      <Thumbnail accent={accent} />
      <span className={styles.templateName}>{name}</span>
    </button>
  );
}

/** Blank workbook, then the templates; `count` shows only the first few, as Home does. */
export function NewTiles({ onDone, count }: { onDone: () => void; count?: number }) {
  const ctx = useFileContext();
  const pick = (template: Template) => {
    newFromTemplate(ctx, template);
    onDone();
  };
  return (
    <div className={styles.templates}>
      <Tile
        name="Blank workbook"
        onOpen={() => {
          newWorkbook();
          onDone();
        }}
      />
      {TEMPLATES.slice(0, count).map((template) => (
        <Tile
          key={template.id}
          name={template.name}
          accent={template.accent}
          onOpen={() => pick(template)}
        />
      ))}
    </div>
  );
}

function RecentRow({ file, onDone }: { file: RecentFile; onDone: () => void }) {
  const ctx = useFileContext();
  const { remove, togglePin } = useRecentFiles.getState();
  const opening = usePending();
  const home = fs.home();
  return (
    <li className={styles.recentRow}>
      <button
        type="button"
        className={styles.recentOpen}
        title={displayPath(file.path, home)}
        aria-busy={opening.busy || undefined}
        onClick={() =>
          opening.run(async () => {
            if (await openPath(ctx, file.path)) onDone();
          })
        }
      >
        {opening.spinning ? (
          <span className={styles.fileIcon}>
            <Spinner size={18} label="Opening" />
          </span>
        ) : (
          <FileSpreadsheet size={22} className={styles.fileIcon} aria-hidden="true" />
        )}
        <span className={styles.recentName}>{basename(file.path)}</span>
        <span className={styles.recentFolder}>{displayPath(dirname(file.path), home)}</span>
        <span className={styles.recentWhen}>{when(file.used)}</span>
      </button>
      <button
        type="button"
        className={styles.rowAction}
        data-on={file.pinned || undefined}
        aria-label={file.pinned ? 'Unpin from list' : 'Pin to list'}
        title={file.pinned ? 'Unpin from list' : 'Pin to list'}
        onClick={() => togglePin(file.path)}
      >
        {file.pinned ? <PinOff size={14} /> : <Pin size={14} />}
      </button>
      <button
        type="button"
        className={styles.rowAction}
        aria-label="Remove from list"
        title="Remove from list"
        onClick={() => remove(file.path)}
      >
        <X size={14} />
      </button>
    </li>
  );
}

export function RecentList({ onDone, empty }: { onDone: () => void; empty: string }) {
  const files = useRecentFiles((state) => state.files);
  if (!files.length) return <p className={styles.empty}>{empty}</p>;
  return (
    <ul className={styles.recent} aria-label="Recent workbooks">
      {sortedRecent(files).map((file) => (
        <RecentRow key={file.path} file={file} onDone={onDone} />
      ))}
    </ul>
  );
}
