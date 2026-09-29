import { EditorState, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { MARGIN_PRESETS, PAPER_SIZES } from '../../shared/model/page';

import {
  marginPresetOf,
  pageOf,
  setMarginPreset,
  setOrientation,
  setPageSetup,
  setPaperSize,
} from './pageSetup';

function apply(state: EditorState, command: Command) {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const blank = () => EditorState.create({ doc: createDocument({ locale: 'en-US' }) });
const preset = (id: string) => {
  const found = MARGIN_PRESETS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found;
};
const paper = (id: string) => {
  const found = PAPER_SIZES.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe('page setup', () => {
  it('starts on Normal margins, and changes to another set', () => {
    const state = blank();
    expect(marginPresetOf(pageOf(state))?.name).toBe('Normal');
    const narrow = apply(state, setMarginPreset(preset('narrow')));
    expect(pageOf(narrow).margins).toMatchObject({ top: 36, bottom: 36, left: 36, right: 36 });
    expect(marginPresetOf(pageOf(narrow))?.name).toBe('Narrow');
    const mirrored = apply(narrow, setMarginPreset(preset('mirrored')));
    expect(pageOf(mirrored).mirrorMargins).toBe(true);
    expect(marginPresetOf(pageOf(mirrored))?.name).toBe('Mirrored');
    const wide = apply(mirrored, setMarginPreset(preset('wide')));
    expect(pageOf(wide).mirrorMargins).toBeUndefined();
  });

  it('turns the page and its margins', () => {
    let state = apply(blank(), setMarginPreset(preset('moderate')));
    state = apply(state, setOrientation('landscape'));
    const page = pageOf(state);
    expect([page.width, page.height, page.orientation]).toEqual([792, 612, 'landscape']);
    expect(page.margins).toMatchObject({ top: 54, bottom: 54, left: 72, right: 72 });
    state = apply(state, setOrientation('portrait'));
    expect(pageOf(state).margins).toMatchObject({ top: 72, bottom: 72, left: 54, right: 54 });
  });

  it('keeps a new paper size the way round the page is', () => {
    let state = apply(blank(), setPaperSize(paper('a4')));
    expect([pageOf(state).width, pageOf(state).height]).toEqual([595.3, 841.9]);
    state = apply(state, setOrientation('landscape'));
    state = apply(state, setPaperSize(paper('legal')));
    expect([pageOf(state).width, pageOf(state).height]).toEqual([1008, 612]);
  });

  it('refuses margins that leave no room for text', () => {
    const state = blank();
    const margins = { ...pageOf(state).margins, left: 300, right: 300 };
    expect(setPageSetup({ margins })(state)).toBe(false);
  });
});
