import { motion, useAnimationControls } from 'framer-motion';
import { ArrowRight, LoaderCircle, Power, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';

import { Avatar } from '@/components/avatar/Avatar';
import { useNow } from '@/hooks/useNow';
import { formatBigClock, formatLongDate } from '@/lib/time';
import { useSessionStore } from '@/stores/session';
import { useSettingsStore } from '@/stores/settings';
import { getAccount, verifyPassword, type UserAccount } from '@/system/users';

import { Wallpaper } from '../desktop/Wallpaper';

import styles from './LockScreen.module.css';

interface LockScreenProps {
  onUnlock: () => void;
  onRestart: () => void;
  onShutDown: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function LockScreen({ onUnlock, onRestart, onShutDown }: LockScreenProps) {
  const now = useNow(1000);
  const use24Hour = useSettingsStore((s) => s.use24HourClock);
  const user = useSessionStore((s) => s.user);
  const displayName = useSessionStore((s) => s.displayName);
  const setUser = useSessionStore((s) => s.setUser);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const enterRef = useRef<HTMLButtonElement>(null);
  const shake = useAnimationControls();

  useEffect(() => {
    let cancelled = false;
    getAccount(user).then(
      (result) => {
        if (cancelled || !result) return;
        setAccount(result);
        setUser(result.name, result.fullName);
        useSessionStore.getState().setCredentials(result.uid, result.groups);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [user, setUser]);

  const needsPassword = account?.hasPassword ?? false;

  const focusField = () => {
    (needsPassword ? inputRef.current : enterRef.current)?.focus();
  };

  useEffect(focusField);

  async function submit(event?: SyntheticEvent) {
    event?.preventDefault();
    if (checking) return;
    if (!needsPassword) {
      onUnlock();
      return;
    }
    setChecking(true);
    const ok = await verifyPassword(user, password).catch(() => false);
    setChecking(false);
    if (ok) {
      onUnlock();
      return;
    }
    setError('Incorrect password');
    setPassword('');
    void shake.start({ x: [0, -14, 12, -9, 6, -3, 0], transition: { duration: 0.45 } });
    inputRef.current?.focus();
  }

  return (
    <motion.div
      className={styles.screen}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.9, ease: EASE } }}
      exit={{ opacity: 0, transition: { duration: 0.55, ease: EASE } }}
      onClick={focusField}
    >
      <Wallpaper blur={28} dim={0.18} />

      <motion.header
        className={styles.clock}
        initial={{ opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0, transition: { delay: 0.15, duration: 0.9, ease: EASE } }}
        exit={{ opacity: 0, y: -40, transition: { duration: 0.45, ease: EASE } }}
      >
        <div className={styles.date}>{formatLongDate(now)}</div>
        <div className={styles.time}>{formatBigClock(now, use24Hour)}</div>
      </motion.header>

      <motion.form
        className={styles.login}
        onSubmit={(event) => void submit(event)}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0, transition: { delay: 0.3, duration: 0.9, ease: EASE } }}
        exit={{ opacity: 0, y: 30, scale: 0.96, transition: { duration: 0.4, ease: EASE } }}
      >
        <button
          type="button"
          className={styles.avatarButton}
          onClick={() => void submit()}
          aria-label={`Log in as ${displayName}`}
        >
          <Avatar name={displayName} size={88} />
        </button>
        <div className={styles.name}>{displayName}</div>

        <motion.div className={styles.field} animate={shake}>
          {needsPassword ? (
            <>
              <input
                ref={inputRef}
                className={styles.input}
                type="password"
                placeholder="Enter Password"
                value={password}
                autoComplete="current-password"
                aria-label="Password"
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
              />
              <button
                type="submit"
                className={styles.submit}
                aria-label="Log in"
                disabled={!password || checking}
              >
                {checking ? (
                  <LoaderCircle size={15} className={styles.spin} />
                ) : (
                  <ArrowRight size={15} />
                )}
              </button>
            </>
          ) : (
            <button type="submit" className={styles.enter} ref={enterRef}>
              Log In <ArrowRight size={14} />
            </button>
          )}
        </motion.div>
        <div className={styles.hint} role="status">
          {error ?? (needsPassword ? '' : 'Press Enter to log in')}
        </div>
      </motion.form>

      <motion.footer
        className={styles.power}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { delay: 0.6, duration: 0.8 } }}
        exit={{ opacity: 0 }}
      >
        <PowerButton label="Restart" onClick={onRestart}>
          <RotateCcw size={18} />
        </PowerButton>
        <PowerButton label="Shut Down" onClick={onShutDown}>
          <Power size={18} />
        </PowerButton>
      </motion.footer>
    </motion.div>
  );
}

function PowerButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.powerButton}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <span className={styles.powerIcon}>{children}</span>
      <span className={styles.powerLabel}>{label}</span>
    </button>
  );
}
