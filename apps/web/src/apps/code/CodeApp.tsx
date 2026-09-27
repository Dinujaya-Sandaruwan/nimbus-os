/**
 * Code: VS Code's workbench in a Nimbus window. The workbench runs in its
 * own page (code.html) inside an iframe and reaches the machine through the
 * host installed here.
 */
import { useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';

import styles from './Code.module.css';
import { installCodeHost } from './host/install';
import { useFrameWindow } from './useFrameWindow';

function workbenchUrl(windowId: string, path: unknown): string {
  const params = new URLSearchParams({ window: windowId });
  if (typeof path === 'string' && path) params.set('path', path);
  return `/code.html?${params.toString()}`;
}

export default function CodeApp({ windowId, args }: AppProps) {
  const window = useWindow();
  const frameRef = useRef<HTMLIFrameElement>(null);
  // Fixed for the window's life: the workbench changes its own address.
  const [src] = useState(() => {
    installCodeHost();
    return workbenchUrl(windowId, args?.path);
  });

  useFrameWindow(frameRef, window, 'Code');

  useCloseGuard(async () => {
    const workbench = frameRef.current?.contentWindow?.nimbusCode;
    const dirty = workbench?.dirtyCount() ?? 0;
    if (!workbench || dirty === 0) return true;
    const choice = await showDialog({
      title:
        dirty === 1
          ? 'Do you want to save the changes you made to 1 file?'
          : `Do you want to save the changes you made to ${dirty} files?`,
      message: 'Your changes will be lost if you don’t save them.',
      windowId: window.id,
      buttons: [
        { label: 'Don’t Save', value: 'discard' },
        { label: 'Cancel', value: 'cancel', role: 'cancel' },
        { label: 'Save All', value: 'save', role: 'default' },
      ],
    });
    if (choice === 'cancel') return false;
    if (choice === 'save') return workbench.saveAll();
    return true;
  });

  return (
    <div className={styles.root}>
      <iframe ref={frameRef} className={styles.frame} src={src} title="Code workbench" />
    </div>
  );
}
