import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorState, TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument, docAttrs, paragraph } from '../../shared/model/document';
import type { ParaProps } from '../../shared/model/types';

import { BordersShadingDialog } from './BordersShadingDialog';

afterEach(cleanup);

function setup(target: string | null = null) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [paragraph('One'), paragraph('Two')]);
  const store = createWriterStore(doc, [], null, 'Test');
  store.getState().set({
    editor: EditorState.create({ doc, selection: TextSelection.create(doc, 1) }),
    dialogTarget: target,
  });
  const onClose = vi.fn();
  render(
    <WriterContext.Provider value={store}>
      <BordersShadingDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  const editor = () => store.getState().editor;
  const props = () => editor().doc.child(0).attrs.props as ParaProps;
  return { onClose, editor, props };
}

const click = (role: string, name: string) => fireEvent.click(screen.getByRole(role, { name }));

describe('BordersShadingDialog', () => {
  it('boxes the paragraph in the style picked, and adds an inside border', () => {
    const { onClose, props } = setup();
    click('option', 'Dashed');
    expect(screen.getByRole('radio', { name: 'Box' }).getAttribute('aria-checked')).toBe('true');
    click('button', 'Inside Border');
    expect(screen.getByRole('radio', { name: 'Custom' }).getAttribute('aria-checked')).toBe('true');
    click('button', 'OK');
    const borders = props().borders ?? {};
    expect(Object.keys(borders)).toEqual(['top', 'bottom', 'left', 'right', 'between']);
    expect(borders.top?.style).toBe('dashed');
    expect(onClose).toHaveBeenCalled();
  });

  it('changes nothing when nothing is changed', () => {
    const { editor } = setup();
    const before = editor().doc;
    click('tab', 'Shading');
    click('button', 'OK');
    expect(editor().doc).toBe(before);
  });

  it('opens on the Page Border tab when opened for the page', () => {
    setup('page');
    expect(screen.getByRole('tab', { name: 'Page Border' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('draws a page border from the Page Border tab', () => {
    const { editor, props } = setup();
    click('tab', 'Page Border');
    click('button', 'Top Border');
    click('button', 'OK');
    expect(docAttrs(editor().doc).page.borders).toEqual({
      top: { style: 'single', width: 0.5, color: 'auto', space: 24 },
    });
    expect(props()).toEqual({});
  });
});
