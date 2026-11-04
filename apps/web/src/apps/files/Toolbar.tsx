import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  LayoutGrid,
  List,
  PanelLeft,
  Search,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';

import styles from './Toolbar.module.css';

export type ViewMode = 'grid' | 'list';

interface ToolbarProps {
  title: string;
  /** Pressing empty toolbar space moves the window. */
  onDragStart: (event: React.PointerEvent<HTMLElement>) => void;
  onDoubleClick: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onNewFolder: () => void;
  /** New folders can't be made here: a shut or unreadable folder, the Trash, or search results. */
  readOnly: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  /** Shown only in a window too narrow to keep the sidebar beside the files. */
  onToggleSidebar: () => void;
}

export function Toolbar(props: ToolbarProps) {
  return (
    <div
      className={styles.toolbar}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget || (event.target as HTMLElement).dataset.drag) {
          props.onDragStart(event);
        }
      }}
      onDoubleClick={(event) => {
        if (event.target === event.currentTarget || (event.target as HTMLElement).dataset.drag) {
          props.onDoubleClick();
        }
      }}
    >
      <div className={styles.sidebarToggle}>
        <ToolButton label="Show Sidebar" onClick={props.onToggleSidebar}>
          <PanelLeft size={16} />
        </ToolButton>
      </div>
      <div className={styles.navButtons}>
        <ToolButton label="Back" disabled={!props.canGoBack} onClick={props.onBack}>
          <ChevronLeft size={18} />
        </ToolButton>
        <ToolButton label="Forward" disabled={!props.canGoForward} onClick={props.onForward}>
          <ChevronRight size={18} />
        </ToolButton>
      </div>
      <div className={styles.toolbarTitle} data-drag>
        {props.title}
      </div>
      <div className={styles.toolbarActions} data-drag>
        <div className={styles.segmented} role="radiogroup" aria-label="View">
          <ToolButton
            label="Icons"
            active={props.view === 'grid'}
            onClick={() => props.onViewChange('grid')}
          >
            <LayoutGrid size={15} />
          </ToolButton>
          <ToolButton
            label="List"
            active={props.view === 'list'}
            onClick={() => props.onViewChange('list')}
          >
            <List size={16} />
          </ToolButton>
        </div>
        <ToolButton label="New Folder" disabled={props.readOnly} onClick={props.onNewFolder}>
          <FolderPlus size={16} />
        </ToolButton>
        <label className={styles.search} data-filled={props.query ? true : undefined}>
          <Search size={13} />
          <input
            value={props.query}
            placeholder="Search"
            aria-label="Search files"
            onChange={(event) => props.onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') props.onQueryChange('');
              event.stopPropagation();
            }}
          />
          {props.query && (
            <button type="button" aria-label="Clear search" onClick={() => props.onQueryChange('')}>
              <X size={11} />
            </button>
          )}
        </label>
      </div>
    </div>
  );
}

function ToolButton({
  label,
  onClick,
  disabled,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.toolButton}
      aria-label={label}
      title={label}
      disabled={disabled}
      data-active={active || undefined}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
