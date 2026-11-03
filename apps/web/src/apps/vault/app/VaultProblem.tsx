import { FolderOpen, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { fs } from '@/system/fs';
import { displayPath } from '@/system/fs/paths';

import type { VaultIndex } from '../shared/data/VaultIndex';
import type { IndexSnapshot } from '../shared/types';
import { PendingButton } from '../shared/ui';

import styles from './Workspace.module.css';

interface VaultProblemProps {
  snapshot: IndexSnapshot;
  index: VaultIndex;
  onOpenVault: () => void;
  /** The vault switcher, when it's open. */
  children?: ReactNode;
}

const CHECK_TIMEOUT_MS = 5000;

/** Looks again and waits for what that finds, so the button can show it's working. */
const checkAgain = (index: VaultIndex) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(done, CHECK_TIMEOUT_MS);
    const stop = index.subscribe(done);
    function done() {
      clearTimeout(timer);
      stop();
      resolve();
    }
    index.recheck();
  });

/** The vault isn't there, or can't be opened. Saying so beats an empty window. */
export function VaultProblem({ snapshot, index, onOpenVault, children }: VaultProblemProps) {
  const win = useWindow();
  const missing = snapshot.status === 'missing';
  return (
    <div className={styles.waiting} onPointerDown={win.startDrag}>
      <div className={styles.problem} role="alert" onPointerDown={(e) => e.stopPropagation()}>
        <h2>{missing ? 'This vault isn’t here yet' : 'This vault couldn’t be opened'}</h2>
        <p>
          {missing
            ? `Nothing is at ${displayPath(snapshot.root, fs.home())}. It will open by itself if it appears.`
            : snapshot.error}
        </p>
        <div className={styles.homeActions}>
          <PendingButton primary icon={<RefreshCw size={13} />} onClick={() => checkAgain(index)}>
            Check again
          </PendingButton>
          <PendingButton icon={<FolderOpen size={13} />} onClick={onOpenVault}>
            Open another vault
          </PendingButton>
        </div>
      </div>
      <div onPointerDown={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
