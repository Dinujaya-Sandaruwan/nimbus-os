import { ClipboardPaste, ClipboardPen, ClipboardType, Copy, Scissors } from 'lucide-react';
import type { ReactNode } from 'react';

import type { MenuEntry } from '@/shell/menu/types';
import { notify } from '@/stores/notifications';

import { activeEditor, activeView, useWriter } from '../../shared/editor/store';
import { RibbonButton } from '../../shared/ui/RibbonButton';
import { RibbonGroup, Row, Rows } from '../../shared/ui/RibbonGroup';

import { pasteClipboard, type PasteMode } from './paste';

const PASTE_OPTIONS: [PasteMode, string, ReactNode][] = [
  ['keep', 'Keep Source Formatting', <ClipboardPaste key="keep" size={16} />],
  ['merge', 'Merge Formatting', <ClipboardPen key="merge" size={16} />],
  ['text', 'Keep Text Only', <ClipboardType key="text" size={16} />],
];

/** Cut and Copy go through the browser, which fills the clipboard from the editor's own handlers. */
function clipboardCommand(command: 'cut' | 'copy') {
  // execCommand is deprecated but remains the only way to have the focused
  // editor put its selection on the clipboard.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  document.execCommand(command);
}

/**
 * Home ▸ Clipboard: Paste, with Word's Paste Options, and Cut and Copy.
 * `painter` is the Format Painter, which lives in its own feature.
 */
export function ClipboardGroup({ painter }: { painter?: ReactNode }) {
  const view = useWriter(activeView);
  const empty = useWriter((state) => activeEditor(state).selection.empty);

  const paste = (mode: PasteMode) => {
    if (!view) return;
    void pasteClipboard(view, mode).then((pasted) => {
      if (!pasted)
        notify({
          appId: 'writer',
          title: 'Writer can’t reach the clipboard',
          body: 'The browser keeps it from the page. Use Ctrl+V to paste.',
        });
    });
  };

  const pasteMenu = (): MenuEntry[] => [
    { type: 'header', label: 'Paste Options:' },
    ...PASTE_OPTIONS.map(([mode, label, icon]) => ({ label, icon, onSelect: () => paste(mode) })),
  ];

  const act = (command: 'cut' | 'copy') => {
    view?.focus();
    clipboardCommand(command);
  };

  return (
    <RibbonGroup label="Clipboard">
      <RibbonButton
        label="Paste"
        icon={<ClipboardPaste size={28} />}
        size="large"
        keys="Mod-v"
        tip="Add what's on the clipboard to the document."
        split
        onClick={() => paste('keep')}
        menu={pasteMenu}
      />
      <Rows>
        <Row>
          <RibbonButton
            label="Cut"
            icon={<Scissors size={16} />}
            showLabel
            keys="Mod-x"
            tip="Take the selection out and put it on the clipboard, to paste somewhere else."
            disabled={empty}
            onClick={() => act('cut')}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Copy"
            icon={<Copy size={16} />}
            showLabel
            keys="Mod-c"
            tip="Put a copy of the selection on the clipboard, to paste somewhere else."
            disabled={empty}
            onClick={() => act('copy')}
          />
        </Row>
        {painter && <Row>{painter}</Row>}
      </Rows>
    </RibbonGroup>
  );
}
