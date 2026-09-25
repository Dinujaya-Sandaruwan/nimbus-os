import { motion } from 'framer-motion';
import { TerminalSquare } from 'lucide-react';
import { useState } from 'react';

import { TerminalView } from '@/apps/terminal/TerminalView';
import { useSessionStore } from '@/stores/session';

import { WindowChrome } from '../window/WindowChrome';

import styles from './Desktop.module.css';
import { Wallpaper } from './Wallpaper';

/**
 * The desktop surface. For now it hosts a single Terminal window; the
 * window manager replaces this in the next stage.
 */
export function Desktop() {
  const user = useSessionStore((s) => s.user);
  const locked = useSessionStore((s) => s.phase === 'locked');
  const [open, setOpen] = useState(true);
  const [title, setTitle] = useState('Terminal');
  const [session, setSession] = useState(0);

  const home = user === 'root' ? '/root' : `/home/${user}`;

  return (
    <div className={styles.desktop}>
      <Wallpaper />
      {open ? (
        <motion.div
          key={session}
          className={styles.window}
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        >
          <WindowChrome
            title={title}
            focused={!locked}
            onClose={() => setOpen(false)}
            onMinimize={() => setOpen(false)}
          >
            <TerminalView
              user={user}
              cwd={home}
              focused={!locked}
              onTitleChange={setTitle}
              onExit={() => setTimeout(() => setOpen(false), 600)}
            />
          </WindowChrome>
        </motion.div>
      ) : (
        <button
          type="button"
          className={styles.launcher}
          onClick={() => {
            setTitle('Terminal');
            setSession((n) => n + 1);
            setOpen(true);
          }}
        >
          <TerminalSquare size={28} />
          <span>Terminal</span>
        </button>
      )}
    </div>
  );
}
