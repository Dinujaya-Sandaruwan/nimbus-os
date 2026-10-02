import { ClipboardPaste, ClipboardPen, ClipboardType, Copy, Scissors } from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, activeView, useWriter } from '../../shared/editor/store';

import { cutOrCopy, PASTE_OPTIONS, pasteInto } from './actions';
import type { PasteMode } from './paste';

const PASTE_ICONS: Record<PasteMode, ReactNode> = {
  keep: <ClipboardPaste size={16} />,
  merge: <ClipboardPen size={16} />,
  text: <ClipboardType size={16} />,
};

/**
 * Home ▸ Clipboard: Paste, with Word's Paste Options, and Cut and Copy.
 * `painter` is the Format Painter, which lives in its own feature.
 */
export function ClipboardGroup({ painter }: { painter?: ReactNode }) {
  const view = useWriter(activeView);
  const empty = useWriter((state) => activeEditor(state).selection.empty);

  const paste = (mode: PasteMode) => {
    if (view) pasteInto(view, mode);
  };

  const pasteMenu = (): MenuEntry[] => [
    { type: 'header', label: 'Paste Options:' },
    ...PASTE_OPTIONS.map(([mode, label]) => ({
      label,
      icon: PASTE_ICONS[mode],
      onSelect: () => paste(mode),
    })),
  ];

  const act = (command: 'cut' | 'copy') => {
    if (view) cutOrCopy(view, command);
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
