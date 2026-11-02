import type { Command, EditorState } from 'prosemirror-state';

import type { MenuEntry } from '@/shell/menu/types';

import { openDialog } from '../../shared/editor/store';
import type { PictureAttrs } from '../../shared/model/picture';

import { ALT_TEXT_DIALOG } from './AltTextDialog';
import { CROP_DIALOG } from './CropDialog';
import { pictureAt, setPictureWrap, WRAPS } from './pictureCommands';

/** A picture's part of the document's right-click menu, when one is selected. */
export function pictureMenu(state: EditorState, run: (command: Command) => void): MenuEntry[] {
  const found = pictureAt(state);
  if (!found) return [];
  const { wrap } = found.node.attrs as PictureAttrs;
  return [
    {
      label: 'Wrap Text',
      submenu: WRAPS.map((option) => ({
        label: option.label,
        checked: wrap === option.wrap,
        onSelect: () => {
          run(setPictureWrap(option.wrap));
        },
      })),
    },
    { label: 'Crop…', onSelect: () => run(openDialog(CROP_DIALOG)) },
    { label: 'Edit Alt Text…', onSelect: () => run(openDialog(ALT_TEXT_DIALOG)) },
  ];
}
