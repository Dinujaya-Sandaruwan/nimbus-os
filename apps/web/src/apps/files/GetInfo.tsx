import { motion } from 'framer-motion';

import { useEscape } from '@/hooks/useEscape';
import { FileIcon } from '@/icons/files/FileIcon';
import { formatBytes } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import type { FileEntry } from '@/system/fs';
import { dirname, displayPath } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';
import { isLockedRoot, useLocks } from '@/system/locks';

import styles from './Files.module.css';
import { modifiedText } from './modified';
import { modeString } from './permissions';

interface GetInfoProps {
  entry: FileEntry;
  home: string;
  onClose: () => void;
}

/** Rows that give nothing away about a password-protected folder. */
const HIDDEN_WHILE_SHUT = new Set(['Size', 'Permissions', 'Owner']);

/** Details about a file: kind, size, location, dates and permissions. */
export function GetInfo({ entry, home, onClose }: GetInfoProps) {
  const type = typeOfEntry(entry);
  useEscape(onClose);
  const session = useSessionStore();
  const open = useLocks((locks) => locks.unlocked.has(entry.path));
  const owner =
    entry.uid === 0 ? 'root' : entry.uid === session.uid ? session.user : `uid ${entry.uid}`;
  // A folder still shut says nothing of what's inside it or who it belongs to.
  const shut = isLockedRoot(entry.path, home) && !open;
  const rows = (
    [
      ['Kind', type.kind],
      [
        'Size',
        type.category === 'folder'
          ? `${entry.size} items`
          : `${formatBytes(entry.size)} (${entry.size.toLocaleString()} bytes)`,
      ],
      ['Where', displayPath(dirname(entry.path), home)],
      ['Modified', modifiedText(entry.mtime, (date) => date.toLocaleString())],
      ['Permissions', modeString(entry.mode)],
      ['Owner', owner],
    ] as [string, string][]
  ).filter(([label]) => !shut || !HIDDEN_WHILE_SHUT.has(label));
  if (entry.target) rows.splice(3, 0, ['Original', entry.target]);
  if (isLockedRoot(entry.path, home)) {
    rows.push(['Protection', open ? 'Password protected, unlocked for now' : 'Password protected']);
  }

  return (
    <motion.div
      className={styles.quickLookBackdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={styles.info}
        role="dialog"
        aria-label={`Info for ${entry.name}`}
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.infoHeader}>
          <FileIcon entry={entry} size={56} home={home} />
          <div>
            <strong>{entry.name}</strong>
            <span>{type.kind}</span>
          </div>
        </div>
        <dl className={styles.infoRows}>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className={styles.infoDone} onClick={onClose}>
          Done
        </button>
      </motion.div>
    </motion.div>
  );
}
