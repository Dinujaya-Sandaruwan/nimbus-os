import { AnimatePresence, motion } from 'framer-motion';
import { Search, SlidersHorizontal, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { NimbusGlyph } from '@/components/brand/NimbusLogo';
import { useNow } from '@/hooks/useNow';
import { formatClock, formatMenuBarDate } from '@/lib/time';
import { networkLabel, useNetworkStore } from '@/stores/network';
import { useSettingsStore } from '@/stores/settings';
import { useWindowsStore } from '@/stores/windows';

import { MenuList } from '../menu/MenuList';
import type { MenuEntry } from '../menu/types';
import { usePanels } from '../panels';

import { mergeMenus, useAppMenusStore } from './app-menus';
import styles from './MenuBar.module.css';
import { defaultMenus, systemMenu } from './menus';

interface OpenMenu {
  index: number;
  rect: DOMRect;
}

export function MenuBar() {
  const focusedId = useWindowsStore((s) => s.focusedId);
  const focused = useWindowsStore((s) => (s.focusedId ? (s.windows[s.focusedId] ?? null) : null));
  const extra = useAppMenusStore((s) => (focusedId ? s.menus[focusedId] : undefined));
  const fullscreen = focused?.mode === 'fullscreen';
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const [revealed, setRevealed] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Rebuilt whenever a menu opens so labels reflect the current state.
  const menus = useMemo(
    () => [
      { label: 'Nimbus', entries: systemMenu(focused) },
      ...mergeMenus(defaultMenus(focused), extra),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focused, extra, open],
  );

  // In full screen the menu bar slides away until the pointer reaches the top.
  useEffect(() => {
    if (!fullscreen) return;
    const onMove = (event: PointerEvent) => {
      const inside = barRef.current?.contains(event.target as Node) ?? false;
      setRevealed(event.clientY <= 3 || inside);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [fullscreen]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!barRef.current?.contains(event.target as Node)) setOpen(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('blur', () => setOpen(null), { once: true });
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  const openAt = (index: number) => {
    const button = buttons.current[index];
    if (button) setOpen({ index, rect: button.getBoundingClientRect() });
  };

  const navigate = (direction: 'left' | 'right') => {
    if (!open) return;
    const next = (open.index + (direction === 'right' ? 1 : -1) + menus.length) % menus.length;
    openAt(next);
  };

  const hidden = fullscreen && !revealed && !open;
  const entries: MenuEntry[] | undefined = open ? menus[open.index]?.entries : undefined;

  return (
    <motion.div
      ref={barRef}
      className={styles.bar}
      role="menubar"
      initial={false}
      animate={{ y: hidden ? '-100%' : '0%' }}
      transition={{ type: 'spring', stiffness: 420, damping: 38 }}
    >
      <div className={styles.menus}>
        {menus.map((menu, index) => (
          <button
            key={menu.label + String(index)}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="menuitem"
            className={styles.menuButton}
            data-app={index === 1 || undefined}
            data-open={open?.index === index || undefined}
            aria-haspopup="menu"
            aria-expanded={open?.index === index}
            aria-label={index === 0 ? 'Nimbus menu' : undefined}
            onPointerDown={(event) => {
              event.preventDefault();
              if (open?.index === index) setOpen(null);
              else openAt(index);
            }}
            onPointerEnter={() => {
              if (open && open.index !== index) openAt(index);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
                event.preventDefault();
                openAt(index);
              }
            }}
          >
            {index === 0 ? <NimbusGlyph size={12} /> : menu.label}
          </button>
        ))}
      </div>
      <StatusArea />
      <AnimatePresence>
        {open && entries && (
          <MenuList
            key={open.index}
            entries={entries}
            position={{ x: open.rect.left, y: open.rect.bottom + 2 }}
            onClose={() => setOpen(null)}
            onNavigate={navigate}
            label={menus[open.index]?.label}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function StatusArea() {
  const now = useNow(1000);
  const use24Hour = useSettingsStore((s) => s.use24HourClock);
  const showSeconds = useSettingsStore((s) => s.showSeconds);
  const toggle = usePanels((s) => s.toggle);
  const panel = usePanels((s) => s.open);
  const network = useNetworkStore((s) => s.state);

  return (
    <div className={styles.status}>
      <StatusButton label={`Network: ${networkLabel(network)}`} onClick={() => toggle('control')}>
        {network === 'online' ? (
          <Wifi size={15} />
        ) : network === 'connecting' ? (
          <Wifi size={15} className={styles.pulse} />
        ) : (
          <WifiOff size={15} />
        )}
      </StatusButton>
      <StatusButton label="Search" onClick={() => toggle('search')} active={panel === 'search'}>
        <Search size={14} />
      </StatusButton>
      <StatusButton
        label="Control Center"
        onClick={() => toggle('control')}
        active={panel === 'control'}
      >
        <SlidersHorizontal size={14} />
      </StatusButton>
      <button
        type="button"
        className={styles.clock}
        data-panel-toggle
        data-open={panel === 'notifications' || undefined}
        onClick={() => toggle('notifications')}
        aria-label="Notification Center"
      >
        <span>{formatMenuBarDate(now)}</span>
        <span>{formatClock(now, { use24Hour, seconds: showSeconds })}</span>
      </button>
    </div>
  );
}

function StatusButton({
  label,
  onClick,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.statusButton}
      data-panel-toggle
      data-open={active || undefined}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
