import { useState } from 'react';

import { prefetchFolders } from '@/system/fs';

import styles from './Sidebar.module.css';
import { sidebarSections } from './sidebar-items';

interface SidebarProps {
  home: string;
  onDragStart: (event: React.PointerEvent<HTMLElement>) => void;
  current: string;
  onNavigate: (path: string) => void;
  onDrop: (event: React.DragEvent, path: string) => void;
  canDrop: (event: React.DragEvent) => boolean;
  /** Whether it's been asked for in a window too narrow to keep it showing. */
  open: boolean;
  onClose: () => void;
}

export function Sidebar({
  home,
  current,
  onNavigate,
  onDrop,
  canDrop,
  onDragStart,
  open,
  onClose,
}: SidebarProps) {
  const [target, setTarget] = useState<string | null>(null);
  return (
    <>
      <div className={styles.scrim} data-open={open || undefined} onClick={onClose} />
      <nav
        className={styles.sidebar}
        data-open={open || undefined}
        aria-label="Sidebar"
        onPointerDown={(event) => {
          // The empty strip under the window controls moves the window.
          if (event.target === event.currentTarget && event.nativeEvent.offsetY < 44)
            onDragStart(event);
        }}
      >
        {sidebarSections(home).map((section) => (
          <div key={section.title} className={styles.sidebarSection}>
            <div className={styles.sidebarTitle}>{section.title}</div>
            {section.items.map((item) => (
              <button
                key={item.path}
                type="button"
                className={styles.sidebarItem}
                data-active={item.path === current || undefined}
                data-drop-target={target === item.path || undefined}
                onClick={() => {
                  onNavigate(item.path);
                  onClose();
                }}
                onPointerEnter={() => prefetchFolders([item.path])}
                onDragOver={(event) => {
                  if (!canDrop(event)) return;
                  event.preventDefault();
                  setTarget(item.path);
                }}
                onDragLeave={() => setTarget(null)}
                onDrop={(event) => {
                  setTarget(null);
                  onDrop(event, item.path);
                }}
              >
                <span className={styles.sidebarIcon}>{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </nav>
    </>
  );
}
