/**
 * X cursor names as CSS cursors: the page shows the host's pointer (X draws
 * none), in the shape the program asked for.
 */

/** Names from the core X cursor font. */
const CORE: Record<string, string> = {
  left_ptr: 'default',
  arrow: 'default',
  top_left_arrow: 'default',
  xterm: 'text',
  hand1: 'pointer',
  hand2: 'pointer',
  watch: 'wait',
  left_ptr_watch: 'progress',
  cross: 'crosshair',
  crosshair: 'crosshair',
  tcross: 'crosshair',
  fleur: 'move',
  question_arrow: 'help',
  sb_h_double_arrow: 'ew-resize',
  sb_v_double_arrow: 'ns-resize',
  left_side: 'w-resize',
  right_side: 'e-resize',
  top_side: 'n-resize',
  bottom_side: 's-resize',
  top_left_corner: 'nw-resize',
  top_right_corner: 'ne-resize',
  bottom_left_corner: 'sw-resize',
  bottom_right_corner: 'se-resize',
  pirate: 'not-allowed',
  circle: 'not-allowed',
  dnd_move: 'grabbing',
  plus: 'cell',
  // Names toolkits use from cursor themes.
  ibeam: 'text',
  size_hor: 'ew-resize',
  size_ver: 'ns-resize',
  size_fdiag: 'nwse-resize',
  size_bdiag: 'nesw-resize',
  size_all: 'move',
  split_h: 'col-resize',
  split_v: 'row-resize',
  openhand: 'grab',
  closedhand: 'grabbing',
  forbidden: 'not-allowed',
  whats_this: 'help',
};

/** Newer programs ask for CSS names directly. */
const CSS = new Set([
  'default',
  'pointer',
  'text',
  'vertical-text',
  'wait',
  'progress',
  'help',
  'crosshair',
  'move',
  'cell',
  'copy',
  'alias',
  'no-drop',
  'not-allowed',
  'grab',
  'grabbing',
  'context-menu',
  'all-scroll',
  'col-resize',
  'row-resize',
  'n-resize',
  'e-resize',
  's-resize',
  'w-resize',
  'ne-resize',
  'nw-resize',
  'se-resize',
  'sw-resize',
  'ew-resize',
  'ns-resize',
  'nesw-resize',
  'nwse-resize',
  'zoom-in',
  'zoom-out',
]);

export function cssCursor(name: string): string {
  const key = name.toLowerCase();
  if (CSS.has(key)) return key;
  return CORE[key] ?? 'default';
}
