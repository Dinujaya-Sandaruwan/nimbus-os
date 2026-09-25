import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';

import { getApp } from '@/apps/registry';
import { NimbusLogo } from '@/components/brand/NimbusLogo';
import { answerDialog, useDialogStore } from '@/stores/dialogs';
import { useLayoutStore } from '@/stores/layout';
import { useWindowsStore } from '@/stores/windows';

import styles from './DialogLayer.module.css';

const WIDTH = 380;

/** Shows the front dialog of the queue. */
export function DialogLayer() {
  const dialog = useDialogStore((s) => s.queue[0]);
  const windows = useWindowsStore((s) => s.windows);
  const viewport = useLayoutStore((s) => s.viewport);
  const panelRef = useRef<HTMLDivElement>(null);

  const owner = dialog?.windowId ? windows[dialog.windowId] : undefined;
  const appId = dialog?.appId ?? owner?.appId;
  const App = appId ? getApp(appId)?.icon : undefined;

  useEffect(() => {
    if (!dialog) return;
    // Give focus back to whatever had it (an editor, a text field) after.
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // Never start on a destructive button: Enter should not destroy.
    const preferred =
      panel?.querySelector<HTMLButtonElement>('[data-role="default"]') ??
      panel?.querySelector<HTMLButtonElement>('[data-role="cancel"]') ??
      panel?.querySelector<HTMLButtonElement>('button');
    preferred?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [dialog]);

  // A sheet hangs from the top of its window; other dialogs are centred.
  const width = Math.min(WIDTH, viewport.width - 32);
  const sheet = owner && !owner.minimized;
  const left = sheet
    ? Math.max(8, owner.bounds.x + (owner.bounds.width - width) / 2)
    : (viewport.width - width) / 2;
  const top = sheet ? owner.bounds.y + 40 : Math.max(60, viewport.height * 0.26);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!dialog) return;
    const byRole = (role: string) => dialog.buttons.find((b) => b.role === role);
    if (event.key === 'Escape') {
      event.preventDefault();
      const cancel = byRole('cancel');
      if (cancel) answerDialog(dialog.id, cancel.value);
    } else if (event.key === 'Tab') {
      // Keep focus inside the dialog.
      const buttons = [...(panelRef.current?.querySelectorAll('button') ?? [])];
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length];
      next?.focus();
      event.preventDefault();
    }
  };

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          key={dialog.id}
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <motion.div
            ref={panelRef}
            className={styles.dialog}
            role="alertdialog"
            aria-modal
            aria-labelledby={`dialog-${dialog.id}-title`}
            aria-describedby={dialog.message ? `dialog-${dialog.id}-message` : undefined}
            style={{ left, top, width }}
            initial={sheet ? { y: -16, opacity: 0 } : { scale: 0.94, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={sheet ? { y: -12, opacity: 0 } : { scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            onKeyDown={onKeyDown}
          >
            <div className={styles.icon}>{App ? <App size={52} /> : <NimbusLogo size={52} />}</div>
            <h2 id={`dialog-${dialog.id}-title`} className={styles.title}>
              {dialog.title}
            </h2>
            {dialog.message && (
              <p id={`dialog-${dialog.id}-message`} className={styles.message}>
                {dialog.message}
              </p>
            )}
            <div className={styles.buttons} data-count={dialog.buttons.length}>
              {dialog.buttons.map((button) => (
                <button
                  key={button.label}
                  type="button"
                  className={styles.button}
                  data-role={button.role}
                  onClick={() => answerDialog(dialog.id, button.value)}
                >
                  {button.label}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
