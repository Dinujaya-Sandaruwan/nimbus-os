import { command, type Command } from '../features/commands/commands';

import type { Layout, LeftPanel } from './useLayout';

interface ExtraCommandsContext {
  activeNote: string | null;
  toggleReadEdit: () => void;
  /** How many tabs are open. */
  tabCount: number;
  folders: readonly string[];
  update: (patch: Partial<Layout>) => void;
  revealInTree: (rel: string) => void;
  showInFiles: (rel: string) => void;
  duplicate: (rel: string) => void;
  trash: (rel: string) => void;
  rename: (rel: string) => void;
  insertTemplate: (rel: string) => void;
  nextTab: () => void;
  previousTab: () => void;
  closeOthers: () => void;
  closeAll: () => void;
}

const LEFT: readonly (readonly [string, LeftPanel])[] = [
  ['Show File Tree', 'files'],
  ['Show Search', 'search'],
  ['Show Tags', 'tags'],
];
const RIGHT: readonly (readonly [string, Layout['rightTab']])[] = [
  ['Show Backlinks', 'backlinks'],
  ['Show Outgoing Links', 'outgoing'],
  ['Show Outline', 'outline'],
];

/** What the palette can do beyond the menus, which only have room for the main things. */
export function extraCommands(context: ExtraCommandsContext): Command[] {
  const { activeNote, tabCount, update } = context;
  const note = activeNote;
  return [
    ...LEFT.map(([name, leftPanel]) =>
      command(`Sidebar: ${name}`, () => update({ leftOpen: true, leftPanel })),
    ),
    ...RIGHT.map(([name, rightTab]) =>
      command(`Links: ${name}`, () => update({ rightOpen: true, rightTab })),
    ),
    command('Files: Expand All Folders', () => update({ expanded: [...context.folders] })),
    command('Files: Collapse All Folders', () => update({ expanded: [] })),
    ...(tabCount > 1
      ? [
          command('Tabs: Next Tab', context.nextTab, { shortcut: '⌥⇧]' }),
          command('Tabs: Previous Tab', context.previousTab, { shortcut: '⌥⇧[' }),
          command('Tabs: Close Other Tabs', context.closeOthers),
        ]
      : []),
    ...(tabCount > 0 ? [command('Tabs: Close All Tabs', context.closeAll)] : []),
    ...(note
      ? [
          command('Note: Toggle Read and Edit', context.toggleReadEdit, { shortcut: '⌘E' }),
          command('Templates: Insert Template', () => context.insertTemplate(note)),
          command('Note: Reveal in File Tree', () => context.revealInTree(note)),
          command('Note: Show in Files', () => context.showInFiles(note)),
          command('Note: Rename…', () => context.rename(note)),
          command('Note: Copy Path', () => void navigator.clipboard.writeText(note)),
          command('Note: Duplicate', () => context.duplicate(note)),
          command('Note: Move to Trash', () => context.trash(note)),
        ]
      : []),
  ];
}
