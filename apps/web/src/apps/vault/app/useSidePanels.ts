import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import type { Layout } from './useLayout';

export type Side = 'left' | 'right';

/*
 * Below these widths a panel floats over the note instead of sitting beside it.
 * The look is in Workspace.module.css, under the same two widths; the state is
 * here because which button shows and what they change depends on them too.
 */
const SIDEBAR_FLOATS_BELOW = 640;
const LINKS_FLOAT_BELOW = 1100;

interface SidePanelsOptions {
  shell: RefObject<HTMLElement | null>;
  layout: Pick<Layout, 'leftOpen' | 'rightOpen'>;
  update: (patch: Partial<Layout>) => void;
  /** Stands for what's in front; a panel floating over it goes when this changes. */
  showing: string;
  /** The window's own focus, so Escape elsewhere on the desktop leaves it alone. */
  focused: boolean;
  /** The shell only appears once the vault's been found, so measure again then. */
  measureAgain: unknown;
}

export interface SidePanels {
  leftFloats: boolean;
  rightFloats: boolean;
  leftShown: boolean;
  rightShown: boolean;
  /** The one floating over the note just now. */
  floating: Side | null;
  show: (side: Side) => void;
  toggle: (side: Side) => void;
  closeFloating: () => void;
}

/**
 * Which side panels show at this width. What the owner chose stays in the layout
 * for when the window is wide again: a panel asked for in a narrow window is only
 * borrowed, so it changes nothing that's remembered.
 */
export function useSidePanels({
  shell,
  layout,
  update,
  showing,
  focused,
  measureAgain,
}: SidePanelsOptions): SidePanels {
  const [room, setRoom] = useState<'wide' | 'middling' | 'narrow'>('wide');
  const [floating, setFloating] = useState<Side | null>(null);

  // The first report comes before the first paint, and is applied at once, so a
  // narrow window never flashes a panel it's about to hide. Only crossing a width
  // changes the state, so dragging a window's edge doesn't redraw everything in it.
  useLayoutEffect(() => {
    const element = shell.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width } = entry.contentRect;
      flushSync(() =>
        setRoom(
          width >= LINKS_FLOAT_BELOW
            ? 'wide'
            : width >= SIDEBAR_FLOATS_BELOW
              ? 'middling'
              : 'narrow',
        ),
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [shell, measureAgain]);

  const [lastShowing, setLastShowing] = useState(showing);
  if (lastShowing !== showing) {
    setLastShowing(showing);
    setFloating(null);
  }

  const leftFloats = room === 'narrow';
  const rightFloats = room !== 'wide';
  const borrowed: Side | null =
    (floating === 'left' && leftFloats) || (floating === 'right' && rightFloats) ? floating : null;

  const leftShown = leftFloats ? borrowed === 'left' : layout.leftOpen;
  const rightShown = rightFloats ? borrowed === 'right' : layout.rightOpen;

  const floats = useCallback(
    (side: Side) => (side === 'left' ? leftFloats : rightFloats),
    [leftFloats, rightFloats],
  );

  const show = useCallback(
    (side: Side) => {
      if (floats(side)) setFloating(side);
      else update(side === 'left' ? { leftOpen: true } : { rightOpen: true });
    },
    [floats, update],
  );

  const toggle = useCallback(
    (side: Side) => {
      if (floats(side)) setFloating((current) => (current === side ? null : side));
      else
        update(side === 'left' ? { leftOpen: !layout.leftOpen } : { rightOpen: !layout.rightOpen });
    },
    [floats, layout.leftOpen, layout.rightOpen, update],
  );

  const closeFloating = useCallback(() => setFloating(null), []);

  useEffect(() => {
    if (!focused || !borrowed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFloating(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focused, borrowed]);

  return {
    leftFloats,
    rightFloats,
    leftShown,
    rightShown,
    floating: borrowed,
    show,
    toggle,
    closeFloating,
  };
}
