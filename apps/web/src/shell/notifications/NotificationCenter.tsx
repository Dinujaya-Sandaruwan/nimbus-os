import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { useNow } from '@/hooks/useNow';
import { formatBytes, formatDuration } from '@/lib/format';
import { formatRelative } from '@/lib/time';
import { useNotificationsStore, type AppNotification } from '@/stores/notifications';
import { useSystemStats } from '@/system/stats';

import { usePanels } from '../panels';
import { usePanelDismiss } from '../usePanelDismiss';

import { appName } from './app-name';
import { NotificationIcon } from './NotificationIcon';
import styles from './Notifications.module.css';

export function NotificationCenter() {
  const open = usePanels((s) => s.open === 'notifications');
  const ref = useRef<HTMLDivElement>(null);
  usePanelDismiss(ref, open);

  // Banners would pile up on top of the list, so opening it clears them.
  useEffect(() => {
    if (open) useNotificationsStore.setState({ banners: [] });
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          ref={ref}
          className={styles.center}
          aria-label="Notification Center"
          initial={{ x: '105%' }}
          animate={{ x: 0 }}
          exit={{ x: '105%', transition: { duration: 0.24, ease: [0.4, 0, 1, 1] } }}
          transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        >
          <CalendarWidget />
          <SystemWidget />
          <NotificationList />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function CalendarWidget() {
  const now = useNow(60_000);
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 7 + i).toLocaleDateString(undefined, { weekday: 'narrow' }),
  );

  return (
    <section className={styles.widget}>
      <header className={styles.widgetHeader}>
        <span className={styles.accentText}>
          {now.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase()}
        </span>
        <span>{now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
      </header>
      <div className={styles.month}>
        {weekdays.map((day, i) => (
          <span key={`h${i}`} className={styles.weekday}>
            {day}
          </span>
        ))}
        {cells.map((day, i) => (
          <span key={i} className={styles.day} data-today={day === now.getDate() || undefined}>
            {day ?? ''}
          </span>
        ))}
      </div>
    </section>
  );
}

function SystemWidget() {
  const stats = useSystemStats(2500);
  const cpu = stats ? stats.cpu.user + stats.cpu.system : 0;
  const memory = stats ? stats.memory.used / stats.memory.total : 0;
  return (
    <section className={styles.widget}>
      <header className={styles.widgetHeader}>
        <span className={styles.accentText}>SYSTEM</span>
        <span>{stats ? `Up ${formatDuration(stats.uptime)}` : 'Measuring…'}</span>
      </header>
      <Meter label="CPU" value={cpu / 100} detail={`${cpu.toFixed(0)}%`} />
      <Meter
        label="Memory"
        value={memory}
        detail={
          stats ? `${formatBytes(stats.memory.used)} of ${formatBytes(stats.memory.total)}` : '—'
        }
      />
      <div className={styles.statLine}>
        <span>Processes</span>
        <span>{stats?.processes.length ?? '—'}</span>
      </div>
    </section>
  );
}

function Meter({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className={styles.meter}>
      <div className={styles.statLine}>
        <span>{label}</span>
        <span>{detail}</span>
      </div>
      <div className={styles.meterTrack}>
        <motion.div
          className={styles.meterFill}
          animate={{ scaleX: Math.min(1, Math.max(0.01, value)) }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </div>
    </div>
  );
}

function NotificationList() {
  const items = useNotificationsStore((s) => s.items);
  const clear = useNotificationsStore((s) => s.clear);
  useNow(30_000);

  return (
    <section className={styles.list}>
      <header className={styles.listHeader}>
        <span>Notifications</span>
        {items.length > 0 && (
          <button type="button" onClick={() => clear()}>
            Clear All
          </button>
        )}
      </header>
      {items.length === 0 && <div className={styles.empty}>No Notifications</div>}
      <AnimatePresence initial={false}>
        {items.map((notification) => (
          <NotificationRow key={notification.id} notification={notification} />
        ))}
      </AnimatePresence>
    </section>
  );
}

function NotificationRow({ notification }: { notification: AppNotification }) {
  const remove = useNotificationsStore((s) => s.remove);
  return (
    <motion.div
      layout
      className={styles.item}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 60, transition: { duration: 0.18 } }}
      onClick={() => notification.onClick?.()}
    >
      <NotificationIcon appId={notification.appId} size={30} />
      <div className={styles.text}>
        <div className={styles.meta}>
          <span>{appName(notification.appId)}</span>
          <span>{formatRelative(notification.time)}</span>
        </div>
        <div className={styles.title}>{notification.title}</div>
        {notification.body && <div className={styles.body}>{notification.body}</div>}
      </div>
      <button
        type="button"
        className={styles.close}
        aria-label="Remove notification"
        onClick={(event) => {
          event.stopPropagation();
          remove(notification.id);
        }}
      >
        <X size={11} strokeWidth={2.5} />
      </button>
    </motion.div>
  );
}
