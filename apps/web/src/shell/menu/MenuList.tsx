import { motion } from 'framer-motion';
import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import styles from './Menu.module.css';
import { isAction, selectable, type MenuAction, type MenuEntry } from './types';

export interface MenuListProps {
  entries: MenuEntry[];
  /** Top-left corner requested for the menu, in viewport pixels. */
  position: { x: number; y: number };
  /** For submenus: the rectangle of the parent row, to flip against. */
  parentRect?: DOMRect;
  onClose: () => void;
  /** Called with 'left'/'right' when arrow keys should move between menu-bar menus. */
  onNavigate?: (direction: 'left' | 'right') => void;
  autoFocus?: boolean;
  minWidth?: number;
  label?: string;
}

const MARGIN = 6;

/** A frosted dropdown menu with submenus and full keyboard navigation. */
export function MenuList({
  entries,
  position,
  parentRect,
  onClose,
  onNavigate,
  autoFocus = true,
  minWidth = 220,
  label,
}: MenuListProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number>(-1);
  const [submenu, setSubmenu] = useState<{ index: number; rect: DOMRect } | null>(null);
  const [placement, setPlacement] = useState(position);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const indices = selectable(entries);

  // Keep the menu inside the viewport, flipping submenus to the left side.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    let { x, y } = position;
    if (x + width > window.innerWidth - MARGIN) {
      x = parentRect ? parentRect.left - width + 4 : window.innerWidth - width - MARGIN;
    }
    if (y + height > window.innerHeight - MARGIN)
      y = Math.max(MARGIN, window.innerHeight - height - MARGIN);
    setPlacement({ x: Math.max(MARGIN, x), y });
  }, [position, parentRect]);

  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const openSubmenuAt = (index: number, element?: HTMLElement | null) => {
    const row = element ?? rowRefs.current[index];
    if (row) setSubmenu({ index, rect: row.getBoundingClientRect() });
  };

  const select = (entry: MenuAction, index: number) => {
    if (entry.disabled) return;
    if (entry.submenu) {
      openSubmenuAt(index);
      return;
    }
    onClose();
    entry.onSelect?.();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const current = indices.indexOf(active);
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive(indices[(current + 1) % indices.length] ?? -1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive(indices[(current - 1 + indices.length) % indices.length] ?? -1);
        break;
      case 'ArrowRight': {
        event.preventDefault();
        const entry = entries[active];
        if (entry && isAction(entry) && entry.submenu) openSubmenuAt(active);
        else onNavigate?.('right');
        break;
      }
      case 'ArrowLeft':
        event.preventDefault();
        if (parentRect) onClose();
        else onNavigate?.('left');
        break;
      case 'Enter':
      case ' ': {
        event.preventDefault();
        const entry = entries[active];
        if (entry && isAction(entry)) select(entry, active);
        break;
      }
      case 'Escape':
        event.preventDefault();
        onClose();
        break;
      default:
        return;
    }
    event.stopPropagation();
  };

  const submenuEntry = submenu ? entries[submenu.index] : undefined;

  // Items without an icon keep an empty slot so labels stay aligned.
  const hasIcons = entries.some((entry) => isAction(entry) && entry.icon !== undefined);

  return createPortal(
    <motion.div
      ref={ref}
      className={styles.menu}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      style={{ left: placement.x, top: placement.y, minWidth }}
      initial={{ opacity: 0, scale: 0.97, y: -3 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {entries.map((entry, index) => {
        if (entry.type === 'separator')
          return <div key={index} className={styles.separator} role="separator" />;
        if (entry.type === 'header') {
          return (
            <div key={index} className={styles.header}>
              {entry.label}
            </div>
          );
        }
        return (
          <div
            key={index}
            ref={(element) => {
              rowRefs.current[index] = element;
            }}
            role="menuitem"
            aria-disabled={entry.disabled || undefined}
            aria-haspopup={entry.submenu ? 'menu' : undefined}
            className={styles.item}
            data-active={active === index || submenu?.index === index || undefined}
            data-danger={entry.danger || undefined}
            onPointerEnter={(event) => {
              if (entry.disabled) return;
              setActive(index);
              if (entry.submenu) openSubmenuAt(index, event.currentTarget);
              else setSubmenu(null);
            }}
            onPointerLeave={() => {
              if (!entry.submenu) setActive(-1);
            }}
            onClick={() => select(entry, index)}
          >
            <span className={styles.check}>
              {entry.checked && <Check size={13} strokeWidth={2.5} />}
            </span>
            {hasIcons && <span className={styles.itemIcon}>{entry.icon}</span>}
            <span className={styles.label}>{entry.label}</span>
            {entry.shortcut && <span className={styles.shortcut}>{entry.shortcut}</span>}
            {entry.submenu && <ChevronRight size={13} className={styles.chevron} />}
          </div>
        );
      })}
      {submenu && submenuEntry && isAction(submenuEntry) && submenuEntry.submenu && (
        <SubMenu
          entries={submenuEntry.submenu}
          rect={submenu.rect}
          onClose={() => setSubmenu(null)}
          onCloseAll={onClose}
        />
      )}
    </motion.div>,
    document.body,
  );
}

function SubMenu({
  entries,
  rect,
  onClose,
  onCloseAll,
}: {
  entries: MenuEntry[];
  rect: DOMRect;
  onClose: () => void;
  onCloseAll: () => void;
}) {
  // Selecting an item in a submenu closes the whole menu tree.
  const wrapped = entries.map((entry) =>
    isAction(entry) && entry.onSelect && !entry.submenu
      ? {
          ...entry,
          onSelect: () => {
            onCloseAll();
            entry.onSelect?.();
          },
        }
      : entry,
  );
  return (
    <MenuList
      entries={wrapped}
      position={{ x: rect.right - 4, y: rect.top - 5 }}
      parentRect={rect}
      onClose={onClose}
      autoFocus={false}
      minWidth={180}
    />
  );
}
