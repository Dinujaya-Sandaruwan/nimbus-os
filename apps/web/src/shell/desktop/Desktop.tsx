import { Dock } from '../dock/Dock';
import { WindowManager } from '../window/WindowManager';

import styles from './Desktop.module.css';
import { Wallpaper } from './Wallpaper';

/** The desktop surface: wallpaper, windows and the dock. */
export function Desktop() {
  return (
    <div className={styles.desktop}>
      <Wallpaper />
      <WindowManager />
      <Dock />
    </div>
  );
}
