import { history, defaultKeymap, historyKeymap } from '@codemirror/commands';
import { closeSearchPanel, findNext, findPrevious, openSearchPanel } from '@codemirror/search';
import {
  Annotation,
  Compartment,
  EditorState,
  Prec,
  StateEffect,
  StateField,
  type Extension,
} from '@codemirror/state';
import { EditorView, keymap, type Command } from '@codemirror/view';

import { blockWidgets } from './blockWidgets';
import {
  addLink,
  enterInList,
  indentLess,
  indentMore,
  toggleBold,
  toggleItalic,
  toggleTaskLines,
} from './commands';
import { editorEnv, type EnvRef } from './env';
import { linkBrackets } from './linkBrackets';
import { linkHovers } from './linkHover';
import { linkClicks } from './links';
import { livePreview } from './livePreview';
import { caretPastMarkers, pointerWatch, revealField } from './reveal';
import { findInNote } from './searchPanel';
import { linkSuggestions } from './suggest';
import { codeColours, noteLanguage } from './syntax';

/** Marks a change that came from outside, like a sync, so it isn't reported back as typing. */
export const externalEdit = Annotation.define<boolean>();

const setSourceMode = StateEffect.define<boolean>();

const sourceMode = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setSourceMode)) return effect.value;
    return value;
  },
});

/** A kept session can predate a hot update of this module, so a missing field isn't fatal. */
/** What can be asked of the editor from outside it, by a menu or the palette. */
export type EditorAction = 'find' | 'bold' | 'italic' | 'link' | 'task' | 'source';

export const isSourceMode = (state: EditorState) => state.field(sourceMode, false) ?? false;

const live = new Compartment();
// Lowest, because marks of lower precedence wrap the others: a Find match then sits inside a tag
// or highlight rather than cutting it in pieces.
const LIVE_PREVIEW: Extension = [Prec.lowest(livePreview), blockWidgets, codeColours];

/** Between Live Preview and plain markdown, keeping the text, caret and undo as they are. */
export const toggleSource: Command = (view) => {
  const next = !isSourceMode(view.state);
  view.dispatch({
    effects: [setSourceMode.of(next), live.reconfigure(next ? [] : LIVE_PREVIEW)],
  });
  return true;
};

const ACTIONS: Record<EditorAction, Command> = {
  find: openSearchPanel,
  bold: toggleBold,
  italic: toggleItalic,
  link: addLink,
  task: toggleTaskLines,
  source: toggleSource,
};

export function runEditorAction(view: EditorView, action: EditorAction) {
  ACTIONS[action](view);
  // The Find bar has taken the keys for itself.
  if (action !== 'find') view.focus();
}

const SOURCE_KEY = 'vault.editor.source';

/** A newly opened note starts in whichever mode was last chosen; each tab then keeps its own. */
function preferredSource(): boolean {
  try {
    return localStorage.getItem(SOURCE_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberSource(source: boolean) {
  try {
    localStorage.setItem(SOURCE_KEY, source ? '1' : '0');
  } catch {
    // Without storage it's just this session's choice.
  }
}

const FIND_SCOPE = 'editor search-panel';

const noteKeys = Prec.high(
  keymap.of([
    { key: 'Enter', run: enterInList },
    { key: 'Tab', run: indentMore, shift: indentLess },
    // Ahead of the stock keys, where Cmd+I selects outward through the syntax.
    { key: 'Mod-b', run: toggleBold, preventDefault: true },
    { key: 'Mod-i', run: toggleItalic, preventDefault: true },
    { key: 'Mod-k', run: addLink, preventDefault: true },
    { key: 'Mod-Shift-e', run: toggleSource, preventDefault: true },
    { key: 'Mod-f', run: openSearchPanel, scope: FIND_SCOPE, preventDefault: true },
    {
      key: 'Mod-g',
      run: findNext,
      shift: findPrevious,
      scope: FIND_SCOPE,
      preventDefault: true,
    },
    { key: 'Escape', run: closeSearchPanel, scope: FIND_SCOPE, stopPropagation: true },
  ]),
);

const reportChanges = EditorView.updateListener.of((update) => {
  const env = update.state.facet(editorEnv).current;
  if (!env) return;
  if (update.docChanged && !update.transactions.some((tr) => tr.annotation(externalEdit))) {
    env.onChange(update.state.doc.toString());
  }
  const source = isSourceMode(update.state);
  if (source !== isSourceMode(update.startState)) env.onSourceChange(source);
});

/** Everything a note's editor is, ready to outlive any one view of it. */
export function createNoteState(text: string, env: EnvRef): EditorState {
  const source = preferredSource();
  return EditorState.create({
    doc: text,
    extensions: [
      noteLanguage,
      revealField,
      caretPastMarkers,
      editorEnv.of(env),
      sourceMode.init(() => source),
      EditorView.editorAttributes.compute([sourceMode], (state) => ({
        class: isSourceMode(state) ? 'cm-vSource' : 'cm-vLive',
      })),
      linkBrackets,
      linkSuggestions,
      noteKeys,
      history(),
      keymap.of([...historyKeymap, ...defaultKeymap]),
      findInNote,
      EditorState.tabSize.of(4),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({
        'aria-label': 'Note text',
        'data-pane-focus': '',
        spellcheck: 'true',
        autocorrect: 'on',
        autocapitalize: 'sentences',
      }),
      // Ahead of linkClicks, which ends the mousedown of any link it claims.
      linkHovers(),
      // Before the pointer watch: a link claimed here must not count as placing the caret.
      linkClicks(),
      pointerWatch,
      live.of(source ? [] : LIVE_PREVIEW),
      reportChanges,
    ],
  });
}
