import { FolderOpen, FolderPlus, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { notify } from '@/stores/notifications';
import { fs } from '@/system/fs';
import { basename, dirname, displayPath } from '@/system/fs/paths';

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

/** Makes a folder and any missing above it. One already there is fine: it may have just appeared. */
async function makeFolder(path: string): Promise<void> {
  if (await fs.stat(path)) return;
  await makeFolder(dirname(path));
  await fs.mkdir(path);
}

/** Makes the missing folder and opens it, so a new machine can start writing. */
async function createVault(root: string, index: VaultIndex) {
  try {
    await makeFolder(root);
  } catch (error) {
    notify({
      appId: 'vault',
      title: 'Couldn’t create this vault',
      body: error instanceof Error ? error.message : 'The folder couldn’t be made.',
    });
    return;
  }
  await checkAgain(index);
}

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
            ? `Nothing is at ${displayPath(snapshot.root, fs.home())} yet. Create it to start writing, or open a folder you already have.`
            : snapshot.error}
        </p>
        <div className={styles.homeActions}>
          {missing ? (
            <PendingButton
              primary
              icon={<FolderPlus size={13} />}
              onClick={() => createVault(snapshot.root, index)}
            >
              Create {basename(snapshot.root)}
            </PendingButton>
          ) : (
            <PendingButton primary icon={<RefreshCw size={13} />} onClick={() => checkAgain(index)}>
              Check again
            </PendingButton>
          )}
          <PendingButton icon={<FolderOpen size={13} />} onClick={onOpenVault}>
            Open another vault
          </PendingButton>
        </div>
      </div>
      <div onPointerDown={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
