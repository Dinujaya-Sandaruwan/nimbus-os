import { useEffect, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useLatest } from '@/hooks/useLatest';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { confirm } from '@/stores/dialogs';
import { notify } from '@/stores/notifications';
import { fs } from '@/system/fs';

import { locateVault } from '../shared/locate';
import { realIo } from '../shared/io';
import { ProgressBar, Skeleton } from '../shared/ui';

import { useEngine } from './useEngine';
import { Workspace } from './Workspace';
import styles from './Workspace.module.css';

interface Place {
  root: string;
  note: string | null;
  /** Goes up with each request, so asking for the same note twice still goes there. */
  nonce: number;
}

const defaultVault = () => `${fs.home()}/Documents/My Notes`;

/** Decides which vault is showing and looks after leaving one safely. */
export default function VaultApp({ args, windowId }: AppProps) {
  const win = useWindow();
  const wanted = typeof args?.path === 'string' ? args.path : null;
  // A path has to be looked at first; otherwise it's the usual vault straight away.
  const [place, setPlace] = useState<Place | null>(() =>
    wanted ? null : { root: defaultVault(), note: null, nonce: 0 },
  );
  const engine = useEngine(place?.root ?? null);
  const latestEngine = useLatest(engine);

  const go = async (path: string) => {
    // Not being able to look is no reason to wait for ever: the index will say what's wrong.
    const found = await locateVault(path, realIo).catch(() => ({ root: path, note: null }));
    const current = latestEngine.current;
    if (current && current.root !== found.root && !(await current.store.flushAll())) {
      notify({
        appId: 'vault',
        title: 'Stayed in this vault',
        body: 'A note here has changes that couldn’t be saved. Sort that out first.',
      });
      return;
    }
    setPlace((previous) => ({
      root: found.root,
      note: found.note,
      nonce: (previous?.nonce ?? 0) + 1,
    }));
  };
  const latestGo = useLatest(go);

  // Each launch with a path goes there, even a second time to the same one.
  useEffect(() => {
    if (typeof args?.path === 'string') void latestGo.current(args.path);
  }, [args, latestGo]);

  useCloseGuard(async () => {
    const current = latestEngine.current;
    if (!current || (await current.store.flushAll())) return true;
    return confirm({
      title: 'Close without saving?',
      message: 'A note has changes that couldn’t be saved, and closing will lose them.',
      confirmLabel: 'Close anyway',
      destructive: true,
      windowId,
      appId: 'vault',
    });
  });

  // Leaving the tab or the page mustn't leave typing behind.
  useEffect(() => {
    if (!engine) return;
    const { store } = engine;
    const onHide = () => {
      if (document.visibilityState === 'hidden') void store.flushAll();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!store.hasUnsaved()) return;
      void store.flushAll();
      event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [engine]);

  if (!place || engine?.root !== place.root) {
    return (
      <div
        className={styles.waiting}
        role="status"
        aria-label="Opening the vault"
        onPointerDown={win.startDrag}
      >
        <ProgressBar />
        <div className={styles.waitingBody}>
          <Skeleton />
        </div>
      </div>
    );
  }

  return (
    <Workspace
      key={place.root}
      engine={engine}
      request={place.note === null ? null : { rel: place.note, nonce: place.nonce }}
      onOpenVault={go}
    />
  );
}
