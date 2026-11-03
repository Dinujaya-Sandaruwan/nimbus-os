import { createRoot } from 'react-dom/client';

import type { BlockDrawer } from '../../shared/blockDrawer';

import { DrawnPart, type DrawerVault } from './DrawnPart';

/** The reader's own drawing, for a block the editor shows in place of its source. */
export function makeDrawer(vault: DrawerVault): BlockDrawer {
  return (host, part, context) => {
    const root = createRoot(host);
    root.render(<DrawnPart vault={vault} part={part} context={context} />);
    return {
      update: (nextPart, nextContext) => {
        root.render(<DrawnPart vault={vault} part={nextPart} context={nextContext} />);
      },
      // The editor can drop a widget while React is mid-render, which can't unmount a root.
      destroy: () => {
        setTimeout(() => {
          root.unmount();
        });
      },
    };
  };
}
