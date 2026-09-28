import type { Command } from 'prosemirror-state';

/**
 * Word's shortcuts are Ctrl shortcuts. ProseMirror's `Mod` is ⌘ on a Mac
 * host, so every `Mod-` binding also answers to Ctrl, as Nimbus's other
 * apps do.
 */
export function withCtrl(bindings: Record<string, Command>): Record<string, Command> {
  const out: Record<string, Command> = {};
  for (const [keys, command] of Object.entries(bindings)) {
    out[keys] = command;
    if (keys.includes('Mod-')) out[keys.replace('Mod-', 'Ctrl-')] ??= command;
  }
  return out;
}

const NAMES: Record<string, string> = {
  Mod: 'Ctrl',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  '[': '[',
  ']': ']',
};

/** "Mod-Shift-z" as Word writes it in a ScreenTip: "Ctrl+Shift+Z". */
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
