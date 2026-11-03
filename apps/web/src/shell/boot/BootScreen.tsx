import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

import { PepolLockup } from '@/components/brand/PepolLogo';
import { useSessionStore } from '@/stores/session';
import { retryStartup } from '@/system/startup';
import { machine } from '@/system/vm/machine';

import styles from './BootScreen.module.css';
import { ProgressBar } from './ProgressBar';

/**
 * Where the bar stands when the 3D room hands over: the `intro-curtain-fill`
 * animation in the room's styles ends here. It's about how far the page has got,
 * not the machine, which is usually ready by then.
 */
const CARRIED_PROGRESS = 0.3;

/** The room's curtain draws the logo at this height too (`intro/shared/brandArt.ts`). */
const BOOT_LOCKUP_HEIGHT = 170;

interface BootScreenProps {
  onFinished: () => void;
  /** The room's curtain is showing this mark and bar: appear as it is, and go on from its bar. */
  carried?: boolean;
}

export function BootScreen({ onFinished, carried = false }: BootScreenProps) {
  const progress = useSessionStore((s) => s.bootProgress);
  const message = useSessionStore((s) => s.bootMessage);
  const error = useSessionStore((s) => s.bootError);
  const [showConsole, setShowConsole] = useState(false);
  const [showMessage, setShowMessage] = useState(false);

  // Fast boots stay clean; the status line and hint appear only if boot takes a while.
  useEffect(() => {
    const timer = setTimeout(() => setShowMessage(true), 1800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowConsole((visible) => !visible);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <motion.div
      className={styles.screen}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.55, ease: [0.4, 0, 0.2, 1] } }}
    >
      <div className={styles.center}>
        <motion.div
          className={styles.logo}
          initial={carried ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <PepolLockup size={BOOT_LOCKUP_HEIGHT} />
        </motion.div>

        {error ? (
          <BootError message={error} onShowDetails={() => setShowConsole(true)} />
        ) : (
          <motion.div
            className={styles.bar}
            initial={carried ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.6 }}
          >
            <ProgressBar
              value={progress}
              from={carried ? CARRIED_PROGRESS : 0}
              onComplete={onFinished}
            />
            <AnimatePresence>
              {showMessage && progress < 1 && (
                <motion.p
                  key="message"
                  className={styles.message}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {message}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {showConsole ? (
        <BootConsole />
      ) : (
        !error && showMessage && <span className={styles.hint}>Press Esc for details</span>
      )}
    </motion.div>
  );
}

function BootError({ message, onShowDetails }: { message: string; onShowDetails: () => void }) {
  return (
    <motion.div
      className={styles.error}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <h1>Pepol couldn’t start</h1>
      <p>{message}</p>
      <div className={styles.errorActions}>
        <button type="button" className={styles.button} onClick={retryStartup}>
          Try Again
        </button>
        <button type="button" className={styles.button} onClick={onShowDetails}>
          Show Details
        </button>
      </div>
    </motion.div>
  );
}

function BootConsole() {
  const ref = useRef<HTMLPreElement>(null);
  const [lines, setLines] = useState<readonly string[]>(() => [...machine.console]);

  useEffect(() => machine.events.on('console', () => setLines([...machine.console])), []);

  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lines]);

  return (
    <pre ref={ref} className={styles.console} aria-label="Boot log">
      {lines.length
        ? lines.join('\n').replaceAll('nimbus', 'pepol')
        : 'Restoring from snapshot — no kernel messages.'}
    </pre>
  );
}
