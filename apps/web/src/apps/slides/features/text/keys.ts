/** Ctrl+B and friends with a shape merely selected; typing in it has its own. */
import type { KeyboardEvent } from 'react';

import { applyText, currentFormat, type Store } from '../../shared/store/ops';

export function textKeyDown(store: Store, event: KeyboardEvent): boolean {
  const state = store.getState();
  if (state.editor || event.altKey || !(event.ctrlKey || event.metaKey)) return false;
  const target = event.target as HTMLElement;
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return false;
  const format = currentFormat(state);
  if (!format) return false;
  const key = event.key.toLowerCase();
  if (event.shiftKey) {
    if (key === '>' || key === '.') applyText(store, { kind: 'grow', delta: 1 }, 'Font Size');
    else if (key === '<' || key === ',') applyText(store, { kind: 'grow', delta: -1 }, 'Font Size');
    else return false;
    return true;
  }
  switch (key) {
    case 'b':
      applyText(store, { kind: 'run', props: { bold: !format.bold } }, 'Bold');
      return true;
    case 'i':
      applyText(store, { kind: 'run', props: { italic: !format.italic } }, 'Italic');
      return true;
    case 'u':
      applyText(store, { kind: 'run', props: { underline: !format.underline } }, 'Underline');
      return true;
    case 'l':
      applyText(store, { kind: 'para', props: { align: 'l' } }, 'Align Left');
      return true;
    case 'e':
      applyText(store, { kind: 'para', props: { align: 'ctr' } }, 'Center');
      return true;
    case 'r':
      applyText(store, { kind: 'para', props: { align: 'r' } }, 'Align Right');
      return true;
    case 'j':
      applyText(store, { kind: 'para', props: { align: 'just' } }, 'Justify');
      return true;
    default:
      return false;
  }
}
