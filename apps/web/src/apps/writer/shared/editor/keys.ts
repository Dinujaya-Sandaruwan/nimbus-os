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
