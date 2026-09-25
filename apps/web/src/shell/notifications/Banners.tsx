import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useNotificationsStore, type AppNotification } from '@/stores/notifications';

import { appName } from './app-name';
import { NotificationIcon } from './NotificationIcon';
import styles from './Notifications.module.css';

const VISIBLE_MS = 5500;
const MAX_BANNERS = 3;

/** Toast banners for new notifications, stacked under the menu bar. */
export function Banners() {
  const banners = useNotificationsStore((s) => s.banners);
  const items = useNotificationsStore((s) => s.items);
  const visible = banners
    .slice(-MAX_BANNERS)
    .map((id) => items.find((n) => n.id === id))
    .filter((n): n is AppNotification => n !== undefined)
    .reverse();

  return (
    <div className={styles.banners} aria-live="polite">
      <AnimatePresence initial={false}>
        {visible.map((notification) => (
          <Banner key={notification.id} notification={notification} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function Banner({ notification }: { notification: AppNotification }) {
  const dismiss = useNotificationsStore((s) => s.dismissBanner);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (hovered) return;
    const timer = setTimeout(() => dismiss(notification.id), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [hovered, dismiss, notification.id]);

  return (
    <motion.div
      layout
      className={styles.banner}
      role="status"
      initial={{ opacity: 0, x: 120, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 140, transition: { duration: 0.22 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.05, right: 0.9 }}
      onDragEnd={(_, info) => {
        if (info.offset.x > 80) dismiss(notification.id);
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onClick={() => {
        notification.onClick?.();
        dismiss(notification.id);
      }}
    >
      <NotificationIcon appId={notification.appId} size={34} />
      <div className={styles.text}>
        <div className={styles.meta}>
          <span>{appName(notification.appId)}</span>
          <span>now</span>
        </div>
        <div className={styles.title}>{notification.title}</div>
        {notification.body && <div className={styles.body}>{notification.body}</div>}
      </div>
      {hovered && (
        <button
          type="button"
          className={styles.close}
          aria-label="Dismiss"
          onClick={(event) => {
            event.stopPropagation();
            dismiss(notification.id);
          }}
        >
          <X size={11} strokeWidth={2.5} />
        </button>
      )}
    </motion.div>
  );
}
