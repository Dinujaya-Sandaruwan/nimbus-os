import { keymap } from 'prosemirror-keymap';
import type { Command, Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';
import { resetPara, setPara } from '../../shared/editor/paragraph';

import { setLineSpacing, stepHanging, stepIndent, toggleSpace } from './commands';
import { toggleMarks } from './formattingMarks';

/** Word's paragraph shortcuts; ScreenTips name them as `PARA_KEYS` spells them. */
export const PARA_KEYS = {
  alignLeft: 'Mod-l',
  center: 'Mod-e',
  alignRight: 'Mod-r',
  justify: 'Mod-j',
  indent: 'Mod-m',
  outdent: 'Mod-Shift-m',
  hang: 'Mod-t',
  unhang: 'Mod-Shift-t',
  single: 'Mod-1',
  double: 'Mod-2',
  oneHalf: 'Mod-5',
  spaceBefore: 'Mod-0',
  reset: 'Mod-q',
  showMarks: 'Mod-*',
} as const;

export function paragraphKeymap(): Plugin {
  const commands: Record<keyof typeof PARA_KEYS, Command> = {
    alignLeft: setPara({ align: 'left' }),
    center: setPara({ align: 'center' }),
    alignRight: setPara({ align: 'right' }),
    justify: setPara({ align: 'justify' }),
    indent: stepIndent(1),
    outdent: stepIndent(-1),
    hang: stepHanging(1),
    unhang: stepHanging(-1),
    single: setLineSpacing(1),
    double: setLineSpacing(2),
    oneHalf: setLineSpacing(1.5),
    spaceBefore: toggleSpace('spaceBefore'),
    reset: resetPara,
    showMarks: toggleMarks,
  };
  // A shortcut is Word's even when there is nothing to change, so the
  // browser never gets Ctrl+R or Ctrl+L.
  const handled =
    (command: Command): Command =>
    (state, dispatch, view) => {
      command(state, dispatch, view);
      return true;
    };
  return keymap(
    withCtrl(
      Object.fromEntries(
        Object.entries(PARA_KEYS).map(([name, keys]) => [
          keys,
          handled(commands[name as keyof typeof PARA_KEYS]),
        ]),
      ),
    ),
  );
}
