import { FilePlus, Files, FolderOpen, FolderPlus, Hash, Search } from 'lucide-react';
import type { ReactNode } from 'react';

import type { IndexSnapshot } from '../shared/types';
import { IconButton } from '../shared/ui';

import type { LeftPanel } from './useLayout';
import styles from './Workspace.module.css';

interface SidebarProps {
  snapshot: IndexSnapshot;
  panel: LeftPanel;
  onPanel: (panel: LeftPanel) => void;
  onNewNote: () => Promise<void>;
  onNewFolder: () => Promise<void>;
  onOpenVault: () => Promise<void>;
  /** The panel showing. */
  children: ReactNode;
}

const PANELS: { id: LeftPanel; label: string; icon: ReactNode }[] = [
  { id: 'files', label: 'Files', icon: <Files size={15} /> },
  { id: 'search', label: 'Search', icon: <Search size={15} /> },
  { id: 'tags', label: 'Tags', icon: <Hash size={15} /> },
];

export function Sidebar({
  snapshot,
  panel,
  onPanel,
  onNewNote,
  onNewFolder,
  onOpenVault,
  children,
}: SidebarProps) {
  const { root, progress, status, listed } = snapshot;
  const name = root.slice(root.lastIndexOf('/') + 1) || root;
  const reading = status === 'crawling';
  const share = progress.total ? Math.round((progress.read / progress.total) * 100) : 0;

  return (
    <>
      <div className={styles.panelTabs}>
        <div role="tablist" aria-label="Sidebar" className={styles.panelTabList}>
          {PANELS.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={panel === id}
              aria-label={label}
              title={label}
              className={panel === id ? styles.panelTabOn : styles.panelTab}
              onClick={() => onPanel(id)}
            >
              {icon}
            </button>
          ))}
        </div>
        {panel === 'files' && (
          <div className={styles.panelActions}>
            <IconButton aria-label="New note" onClick={onNewNote}>
              <FilePlus size={15} />
            </IconButton>
            <IconButton aria-label="New folder" onClick={onNewFolder}>
              <FolderPlus size={15} />
            </IconButton>
          </div>
        )}
      </div>
      <div className={styles.panelBody}>{children}</div>
      <footer className={styles.sideFooter}>
        <div className={styles.footerRow}>
          <span className={styles.vaultName} title={root}>
            {name}
          </span>
          <IconButton aria-label="Open another vault" onClick={onOpenVault}>
            <FolderOpen size={14} />
          </IconButton>
        </div>
        <div className={styles.footerStatus} role="status">
          {!listed && reading && 'Finding notes'}
          {listed && reading && `Reading notes, ${progress.read} of ${progress.total}`}
          {!reading && `${progress.total} ${progress.total === 1 ? 'note' : 'notes'}`}
          {progress.failed > 0 && `, ${progress.failed} couldn’t be read`}
        </div>
        <div className={styles.meter} aria-hidden="true">
          {reading && (
            <span
              className={listed ? styles.meterFill : styles.meterUnknown}
              style={listed ? { width: `${share}%` } : undefined}
            />
          )}
        </div>
      </footer>
    </>
  );
}
