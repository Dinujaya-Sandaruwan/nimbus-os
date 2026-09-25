import { AnimatePresence } from 'framer-motion';
import { useEffect } from 'react';

import { useContextMenu } from './context-menu';
import { MenuList } from './MenuList';

/** Renders the active context menu and dismisses it on outside clicks. */
export function ContextMenuLayer() {
  const menu = useContextMenu((s) => s.menu);
  const close = useContextMenu((s) => s.close);

  useEffect(() => {
    if (!menu) return;
    const dismiss = () => close();
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('blur', dismiss);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('blur', dismiss);
      window.removeEventListener('resize', dismiss);
    };
  }, [menu, close]);

  return (
    <AnimatePresence>
      {menu && (
        <MenuList
          key={`${menu.x},${menu.y}`}
          entries={menu.entries}
          position={{ x: menu.x, y: menu.y }}
          onClose={close}
          label="Context menu"
        />
      )}
    </AnimatePresence>
  );
}
