import type { ReactNode } from 'react';

export interface MenuAction {
  type?: 'item';
  label: string;
  /** Display string for the keyboard shortcut, e.g. "⌥W". */
  shortcut?: string;
  icon?: ReactNode;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  onSelect?: () => void;
  submenu?: MenuEntry[];
}

export interface MenuSeparator {
  type: 'separator';
}

export interface MenuHeader {
  type: 'header';
  label: string;
}

export type MenuEntry = MenuAction | MenuSeparator | MenuHeader;

export function isAction(entry: MenuEntry): entry is MenuAction {
  return entry.type === undefined || entry.type === 'item';
}

/** Actionable entries, used for keyboard navigation. */
export function selectable(entries: MenuEntry[]): number[] {
  return entries.flatMap((entry, index) => (isAction(entry) && !entry.disabled ? [index] : []));
}
