import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';

import { fieldCode, insertField, unlinkFields, updateFields, type FieldContext } from './fields';
import { useDateTimePrefs } from './prefs';

/** Alt+Shift+D puts in today's date as a field that updates, in the default picture. */
export const DATE_KEY = 'Alt-Shift-d';
/** Alt+Shift+T puts in the time. */
export const TIME_KEY = 'Alt-Shift-t';
/** F9 works out the selected fields afresh. */
export const UPDATE_KEY = 'F9';

/** Word's field keys; `context` gives what fields read from outside the document. */
export function fieldKeymap(context: () => FieldContext): Plugin {
  return keymap(
    withCtrl({
      [DATE_KEY]: (state, dispatch) =>
        insertField(fieldCode('DATE', useDateTimePrefs.getState().datePicture), context())(
          state,
          dispatch,
        ),
      [TIME_KEY]: (state, dispatch) =>
        insertField(fieldCode('TIME', useDateTimePrefs.getState().timePicture), context())(
          state,
          dispatch,
        ),
      'Alt-Shift-p': (state, dispatch) => insertField('PAGE', context())(state, dispatch),
      [UPDATE_KEY]: (state, dispatch) => updateFields(context())(state, dispatch),
      'Mod-Shift-F9': unlinkFields,
    }),
  );
}
