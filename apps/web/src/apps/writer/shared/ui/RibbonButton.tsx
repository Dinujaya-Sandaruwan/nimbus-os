import { ChevronDown } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { screenTip } from '@/components/office/keys';
import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { Popover } from './Popover';
import styles from './Ribbon.module.css';

export interface RibbonButtonProps {
  label: string;
  icon?: ReactNode;
  /** Large buttons stand the height of the ribbon with the label beneath. */
  size?: 'large' | 'small';
  /** Small buttons show only their icon unless this is set. */
  showLabel?: boolean;
  /** For toggles: whether the state is on. */
  pressed?: boolean;
  disabled?: boolean;
  /** ProseMirror key spec, shown in the ScreenTip as Word writes it. */
  keys?: string;
  /** A sentence for the ScreenTip under the name. */
  tip?: string;
  onClick?: () => void;
  /** For buttons a double-click does more on, as the Format Painter. */
  onDoubleClick?: () => void;
  /** A dropdown: a menu, or a panel given a function that closes it. */
  menu?: () => MenuEntry[];
  panel?: (close: () => void) => ReactNode;
  /**
   * With a dropdown, whether the button acts on a click and only its arrow
   * opens the dropdown, as Word's split buttons do.
   */
  split?: boolean;
}

/** Word's ribbon button in all its forms: plain, toggle, dropdown and split. */
export function RibbonButton({
  label,
  icon,
  size = 'small',
  showLabel = size === 'large',
  pressed,
  disabled,
  keys,
  tip,
  onClick,
  onDoubleClick,
  menu,
  panel,
  split = false,
}: RibbonButtonProps) {
  const root = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const open = anchor !== null;
  const dropdown = menu !== undefined || panel !== undefined;

  const openDropdown = () => {
    const element = root.current;
    if (!element) return;
    if (menu) {
      const rect = element.getBoundingClientRect();
      useContextMenu.getState().open({ x: rect.left, y: rect.bottom + 2 }, menu());
    } else {
      setAnchor((current) => (current ? null : element));
    }
  };

  const title = screenTip(label, keys, tip);
  const main = (
    <button
      type="button"
      className={styles.main}
      aria-label={label}
      aria-pressed={pressed}
      aria-haspopup={dropdown && !split ? (menu ? 'menu' : 'dialog') : undefined}
      aria-expanded={dropdown && !split ? open : undefined}
      title={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={dropdown && !split ? openDropdown : onClick}
      onDoubleClick={onDoubleClick}
    >
      {icon && <span className={styles.icon}>{icon}</span>}
      {showLabel && (
        <span className={styles.label}>
          {label}
          {dropdown && !split && size === 'large' && <ChevronDown size={10} />}
        </span>
      )}
      {dropdown && !split && size === 'small' && (
        <ChevronDown size={10} className={styles.chevron} />
      )}
    </button>
  );

  return (
    <div
      ref={root}
      className={styles.button}
      data-size={size}
      data-split={split || undefined}
      data-open={open || undefined}
    >
      {main}
      {dropdown && split && (
        <button
          type="button"
          className={styles.arrow}
          aria-label={`${label} options`}
          aria-haspopup={menu ? 'menu' : 'dialog'}
          aria-expanded={open}
          title={label}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={openDropdown}
        >
          <ChevronDown size={10} />
        </button>
      )}
      {anchor && panel && (
        <Popover anchor={anchor} onClose={close} label={label}>
          {panel(close)}
        </Popover>
      )}
    </div>
  );
}
