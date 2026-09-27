import type { MouseEvent } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { toMenuBar, type StudioEntry } from '../../commands/shortcuts';

/** Opens Studio menu entries as a context menu at the event. */
export function menuAt(event: MouseEvent, entries: StudioEntry[]): void {
  const [menu] = toMenuBar([{ label: '', entries }]);
  if (menu) openContextMenu(event, menu.entries);
}
