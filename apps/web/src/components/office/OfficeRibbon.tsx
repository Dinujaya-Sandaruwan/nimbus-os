import { ChevronUp, Pin } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useDragHandle } from './dragHandle';
import styles from './OfficeRibbon.module.css';
import { keyTip } from './ribbonControls';
import { RibbonGroups } from './RibbonGroups';

export interface TabDef {
  id: string;
  label: string;
  content: ReactNode;
  /** Contextual tabs (Table Design, Picture Format) are drawn in colour. */
  contextual?: boolean;
  /** The letters Alt shows on the tab, as H for Home. */
  keyTip?: string;
}

export interface OfficeRibbonProps {
  tabs: TabDef[];
  /** The selected tab's id; the first tab shows when no tab has it. */
  tab: string;
  onSelect: (id: string) => void;
  /** Whether only the tabs show, as after Collapse the Ribbon. */
  collapsed: boolean;
  /** Collapse or pin the ribbon, from its button or a double-click on a tab. */
  onCollapsedChange: (collapsed: boolean) => void;
  /**
   * Called when a click on a dropped-down ribbon closes it, to hand focus
   * back to the document or sheet.
   */
  onPeekDone?: () => void;
  /** Before the tabs, e.g. File. */
  start?: ReactNode;
  /** After the tabs, e.g. Comments. */
  end?: ReactNode;
}

/**
 * The Office apps' ribbon: a row of tabs over the selected tab's groups.
 * Collapsed, only the tabs show and a click on one drops its groups over
 * the page until the next click elsewhere. It keeps no state of its own
 * beyond that drop-down; the app holds the tab and whether it's collapsed.
 */
export function OfficeRibbon({
  tabs,
  tab,
  onSelect,
  collapsed,
  onCollapsedChange,
  onPeekDone,
  start,
  end,
}: OfficeRibbonProps) {
  const [peek, setPeek] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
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

  // A narrow window scrolls the tabs: a tab that just appeared, as Chart Design, comes into view.
  const currentId = current?.id;
  useEffect(() => {
    if (currentId === undefined) return;
    const list = tabList.current;
    const selected = list?.querySelector('[data-current]');
    if (!list || !selected) return;
    const tabBox = selected.getBoundingClientRect();
    const listBox = list.getBoundingClientRect();
    if (tabBox.right > listBox.right) list.scrollLeft += tabBox.right - listBox.right;
    else if (tabBox.left < listBox.left) list.scrollLeft -= listBox.left - tabBox.left;
  }, [currentId]);

  const select = (id: string) => {
    onSelect(id);
    if (collapsed) setPeek((open) => id !== tab || !open);
  };

  const toggleCollapsed = () => {
    onCollapsedChange(!collapsed);
    setPeek(false);
  };

  const showBody = !collapsed || peek;

  return (
    <div ref={root} className={styles.ribbon} data-collapsed={collapsed || undefined}>
      <div
        ref={tabList}
        className={styles.tabs}
        role="tablist"
        aria-label="Ribbon"
        onWheel={(event) => {
          event.currentTarget.scrollLeft += event.deltaY;
        }}
        {...drag}
      >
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
            onDoubleClick={toggleCollapsed}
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
              onPeekDone?.();
            }
          }}
        >
          <RibbonGroups key={current.id}>{current.content}</RibbonGroups>
          <button
            type="button"
            className={styles.collapse}
            aria-label={collapsed ? 'Pin the ribbon' : 'Collapse the ribbon'}
            title={collapsed ? 'Pin the ribbon' : 'Collapse the ribbon (Ctrl+F1)'}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              toggleCollapsed();
            }}
          >
            {collapsed ? <Pin size={13} /> : <ChevronUp size={14} />}
          </button>
        </div>
      )}
    </div>
  );
}
