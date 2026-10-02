import { ChevronUp, Pin } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { keyTip } from '@/components/office/ribbonControls';

import type { RibbonTab } from '../../shared/editor/store';
import { activeView, useWriter } from '../../shared/editor/store';
import { useDragHandle } from '../drag';

import styles from './Ribbon.module.css';

export interface TabDef {
  id: string;
  label: string;
  content: ReactNode;
  /** Contextual tabs (Table Design, Picture Format) are drawn in colour. */
  contextual?: boolean;
  /** The letters Alt shows on the tab, as H for Home. */
  keyTip?: string;
}

interface Props {
  tabs: TabDef[];
  /** Before the tabs, e.g. File. */
  start?: ReactNode;
  /** After the tabs, e.g. Comments. */
  end?: ReactNode;
}

/**
 * Word's ribbon: a row of tabs over the selected tab's groups. Collapsed,
 * only the tabs show and a click on one drops its groups over the page
 * until the next click elsewhere.
 */
export function Ribbon({ tabs, start, end }: Props) {
  const tab = useWriter((state) => state.tab);
  const collapsed = useWriter((state) => state.ribbonCollapsed);
  const set = useWriter((state) => state.set);
  const view = useWriter(activeView);
  const [peek, setPeek] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const drag = useDragHandle();

  const current = tabs.find((candidate) => candidate.id === tab) ?? tabs[0];

  useEffect(() => {
    if (!peek) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (root.current?.contains(target) || target.closest('[role="menu"], [role="dialog"]'))
        return;
      setPeek(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [peek]);

  const select = (id: string) => {
    set({ tab: id as RibbonTab });
    if (collapsed) setPeek((open) => id !== tab || !open);
  };

  const showBody = !collapsed || peek;

  return (
    <div ref={root} className={styles.ribbon} data-collapsed={collapsed || undefined}>
      <div className={styles.tabs} role="tablist" aria-label="Ribbon" {...drag}>
        {start}
        {tabs.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={candidate.id === current?.id && showBody}
            data-current={candidate.id === current?.id || undefined}
            data-contextual={candidate.contextual || undefined}
            {...(candidate.keyTip ? keyTip(candidate.keyTip) : {})}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => select(candidate.id)}
            onDoubleClick={() => {
              set({ ribbonCollapsed: !collapsed });
              setPeek(false);
            }}
          >
            {candidate.label}
          </button>
        ))}
        <div className={styles.tabsEnd}>{end}</div>
      </div>
      {showBody && current && (
        <div
          className={styles.body}
          role="tabpanel"
          aria-label={current.label}
          data-peek={(collapsed && peek) || undefined}
          onClick={() => {
            if (peek) {
              setPeek(false);
              view?.focus();
            }
          }}
        >
          <div className={styles.groups}>{current.content}</div>
          <button
            type="button"
            className={styles.collapse}
            aria-label={collapsed ? 'Pin the ribbon' : 'Collapse the ribbon'}
            title={collapsed ? 'Pin the ribbon' : 'Collapse the ribbon (Ctrl+F1)'}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              set({ ribbonCollapsed: !collapsed });
              setPeek(false);
            }}
          >
            {collapsed ? <Pin size={13} /> : <ChevronUp size={14} />}
          </button>
        </div>
      )}
    </div>
  );
}
