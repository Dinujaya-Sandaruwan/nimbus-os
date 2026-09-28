import { FileDigit, PanelBottom, PanelTop } from 'lucide-react';
import type { Command } from 'prosemirror-state';

import type { MenuEntry } from '@/shell/menu/types';

import { activeView, openDialog, useWriter, useWriterStore } from '../../shared/editor/store';
import { RibbonButton } from '../../shared/ui/RibbonButton';
import { RibbonGroup } from '../../shared/ui/RibbonGroup';

import {
  currentKind,
  designContent,
  numberContent,
  removePageNumbers,
  removeStories,
  setStory,
  type NumberDesign,
} from './insert';
import { PAGE_NUMBER_DIALOG } from './PageNumberDialog';
import { storyName, type Part } from './stories';

const NOUN: Record<Part, string> = { headers: 'Header', footers: 'Footer' };

/**
 * Insert ▸ Header & Footer: a header or footer from Word's gallery, or
 * page numbers at the top or bottom of every page.
 */
export function HeaderFooterGroup() {
  const store = useWriterStore();
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);

  // Headers, footers and page numbering are the body's, even from inside one;
  // the cursor goes back to where it was typing, so Ctrl+Z takes it back.
  const onBody = (command: Command) => {
    const writer = store.getState();
    command(writer.editor, writer.apply);
    activeView(store.getState())?.focus();
  };
  const edit = (part: Part) => {
    const writer = store.getState();
    writer.set({ storyName: storyName(part, writer.currentPage), tab: 'header-footer' });
  };
  const put = (part: Part, content: ReturnType<typeof designContent>) => {
    const writer = store.getState();
    onBody(setStory(part, currentKind(writer.editor, writer.currentPage), content));
    edit(part);
  };

  const storyMenu = (part: Part) => (): MenuEntry[] => [
    { type: 'header', label: 'Built-in' },
    { label: 'Blank', onSelect: () => put(part, designContent(part, 'blank')) },
    {
      label: 'Blank (Three Columns)',
      onSelect: () => put(part, designContent(part, 'threeColumns')),
    },
    { type: 'separator' },
    { label: `Edit ${NOUN[part]}`, onSelect: () => edit(part) },
    {
      label: `Remove ${NOUN[part]}`,
      disabled: !removeStories(part)(editor),
      onSelect: () => onBody(removeStories(part)),
    },
  ];

  const numbers = (part: Part): MenuEntry[] =>
    (
      [
        ['left', 'Plain Number 1'],
        ['center', 'Plain Number 2'],
        ['right', 'Plain Number 3'],
        ['pageOfPages', 'Page X of Y'],
      ] as const satisfies readonly (readonly [NumberDesign, string])[]
    ).map(([design, label]) => ({
      label,
      onSelect: () => put(part, numberContent(part, design)),
    }));

  const numberMenu = (): MenuEntry[] => [
    { label: 'Top of Page', submenu: numbers('headers') },
    { label: 'Bottom of Page', submenu: numbers('footers') },
    { type: 'separator' },
    { label: 'Format Page Numbers…', onSelect: () => run(openDialog(PAGE_NUMBER_DIALOG), false) },
    {
      label: 'Remove Page Numbers',
      disabled: !removePageNumbers()(editor),
      onSelect: () => onBody(removePageNumbers()),
    },
  ];

  return (
    <RibbonGroup label="Header & Footer">
      <RibbonButton
        label="Header"
        icon={<PanelTop size={26} />}
        size="large"
        tip="Headers repeat content at the top of every page, such as a title or a date."
        menu={storyMenu('headers')}
      />
      <RibbonButton
        label="Footer"
        icon={<PanelBottom size={26} />}
        size="large"
        tip="Footers repeat content at the bottom of every page, such as page numbers."
        menu={storyMenu('footers')}
      />
      <RibbonButton
        label="Page Number"
        icon={<FileDigit size={26} />}
        size="large"
        tip="Number the pages of your document."
        menu={numberMenu}
      />
    </RibbonGroup>
  );
}
