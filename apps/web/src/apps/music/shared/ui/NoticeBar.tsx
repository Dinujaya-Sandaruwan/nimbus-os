/** What Music has to tell the listener: a lasting notice, or a confirmation that passes. */
import { Info } from 'lucide-react';

import { useNavStore } from '../nav';

import { Spinner } from './Spinner';

import styles from './NoticeBar.module.css';

export function NoticeBar() {
  const notice = useNavStore((s) => s.notice);
  if (!notice) return null;
  return (
    <div className={styles.notice} role="status">
      <Info size={14} />
      <span>{notice.text}</span>
      {notice.action && (
        <button type="button" onClick={notice.action.run}>
          {notice.action.label}
        </button>
      )}
    </div>
  );
}

export function Flash() {
  const flash = useNavStore((s) => s.flash);
  if (!flash) return null;
  return (
    <div className={styles.flash} role="status">
      {flash.busy && <Spinner size={14} />}
      <span>{flash.text}</span>
      {flash.action && (
        <button type="button" onClick={flash.action.run}>
          {flash.action.label}
        </button>
      )}
    </div>
  );
}
