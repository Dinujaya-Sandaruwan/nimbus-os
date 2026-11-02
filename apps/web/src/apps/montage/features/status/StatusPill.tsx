/**
 * Long jobs that run after a menu has closed (saving, opening, importing,
 * making proxies) report through the store's `status`. The Project panel's
 * footer shows it, but that panel may be hidden, so this floats it over the
 * workspace with a spinner, after a short delay so quick jobs don't flash,
 * then briefly says how the job ended.
 */
import { useEffect, useRef, useState } from 'react';

import { useMontage } from '../../shared/store/store';
import styles from './StatusPill.module.css';

const SHOW_DELAY_MS = 120;
const RESULT_MS = 2000;
const NOTICE_MS = 6000;

/** Status text ending in an ellipsis means the job is still running. */
const isBusyStatus = (status: string | null) => status?.endsWith('…') ?? false;

export function StatusPill() {
  const status = useMontage((s) => s.status);
  const [shown, setShown] = useState<{ text: string; busy: boolean } | null>(null);
  const wasBusy = useRef(false);
  const notice = useMontage((s) => s.notice);
  const [expired, setExpired] = useState<typeof notice>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setExpired(notice);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);

  useEffect(() => {
    const busy = isBusyStatus(status);
    const finished = wasBusy.current && !busy;
    const started = !wasBusy.current && busy;
    wasBusy.current = busy;
    if (status && busy) {
      if (!started) {
        setShown({ text: status, busy });
        return;
      }
      const timer = setTimeout(() => {
        setShown({ text: status, busy });
      }, SHOW_DELAY_MS);
      return () => {
        clearTimeout(timer);
      };
    }
    if (status && finished) {
      setShown({ text: status, busy: false });
      const timer = setTimeout(() => {
        setShown(null);
      }, RESULT_MS);
      return () => {
        clearTimeout(timer);
      };
    }
    setShown(null);
    return undefined;
  }, [status]);

  const text = shown?.text ?? (notice !== expired ? notice?.text : null);
  if (!text) return null;
  return (
    <div className={styles.pill} role="status">
      {shown?.busy && <span className={styles.spinner} aria-hidden="true" />}
      {text}
    </div>
  );
}
