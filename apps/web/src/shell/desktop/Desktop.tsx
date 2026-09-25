import { useEffect } from 'react';

import { useWindowsStore } from '@/stores/windows';

import { WindowManager } from '../window/WindowManager';

import styles from './Desktop.module.css';
import { Wallpaper } from './Wallpaper';

/** The desktop surface: wallpaper, windows and (soon) the shell chrome. */
export function Desktop() {
  useEffect(() => {
    const state = useWindowsStore.getState();
    if (Object.keys(state.windows).length === 0) state.open('terminal');
  }, []);

  return (
    <div className={styles.desktop}>
      <Wallpaper />
      <WindowManager />
    </div>
  );
}
