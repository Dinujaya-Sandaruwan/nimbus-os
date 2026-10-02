const NAMES: Record<string, string> = {
  Mod: 'Ctrl',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  '[': '[',
  ']': ']',
};

/**
 * A key spec as the Office apps write it in a ScreenTip: "Mod-Shift-z" is
 * "Ctrl+Shift+Z". Specs are ProseMirror's style, `Mod` standing for Ctrl.
 */
export function keyLabel(keys: string): string {
  return keys
    .split(/-(?!$)/)
    .map((part) => NAMES[part] ?? (part.length === 1 ? part.toUpperCase() : part))
    .join('+');
}

/** A ScreenTip: the command, its shortcut and what it does. */
export function screenTip(label: string, keys?: string, tip?: string): string {
  const title = keys ? `${label} (${keyLabel(keys)})` : label;
  return tip ? `${title}\n${tip}` : title;
}
