import { Loader2, Lock } from 'lucide-react';
import { useRef, useState } from 'react';

import { basename } from '@/system/fs/paths';
import { canUnlockFolders, unlockFolder } from '@/system/locks';

import styles from './Locks.module.css';

const FAILURES = {
  wrong: 'That password isn’t right. Try again.',
  failed: 'The folder couldn’t be unlocked. Try again.',
  'no-password': 'No password has been set for these folders yet.',
};

/** Stands in for a password-protected folder's contents until the password is given. */
export function LockedFolder({ root }: { root: string }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failures, setFailures] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const canUnlock = canUnlockFolders();

  const submit = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    const result = await unlockFolder(root, password);
    // Once unlocked the folder takes this panel's place.
    if (result === 'unlocked') return;
    setBusy(false);
    setPassword('');
    setError(FAILURES[result]);
    // A new key shakes the form again.
    setFailures((count) => count + 1);
    // The field was disabled while checking, and only takes focus again now that it isn't.
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div className={styles.panel}>
      <form
        key={failures}
        className={styles.card}
        data-shake={failures > 0 || undefined}
        onSubmit={(event) => void submit(event)}
      >
        <span className={styles.icon}>
          <Lock size={26} strokeWidth={1.8} aria-hidden />
        </span>
        <h2 className={styles.name}>{basename(root)}</h2>
        <p className={styles.about}>This folder is password protected.</p>
        {canUnlock ? (
          <div className={styles.entry}>
            <input
              ref={inputRef}
              className={styles.input}
              type="password"
              value={password}
              placeholder="Password"
              aria-label={`Password for ${basename(root)}`}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'locked-folder-error' : undefined}
              autoComplete="off"
              autoFocus
              disabled={busy}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="submit"
              className={styles.unlock}
              disabled={!password}
              data-busy={busy || undefined}
              aria-busy={busy}
            >
              <span className={styles.unlockLabel}>Unlock</span>
              <Loader2 className={styles.spinner} size={15} aria-hidden />
            </button>
          </div>
        ) : (
          <p className={styles.unset}>
            No password has been set yet. Add <code>PEPOL_LOCKED_FOLDERS_PASSWORD</code> to the
            environment file to open it.
          </p>
        )}
        <p id="locked-folder-error" className={styles.error} role="alert">
          {error}
        </p>
      </form>
    </div>
  );
}
