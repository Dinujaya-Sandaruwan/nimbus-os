import { EditorState, NodeSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { pictureDeclarations, type PictureAttrs } from '../../shared/model/picture';
import { schema } from '../../shared/model/schema';

import {
  cropPicture,
  pictureAt,
  resetPicture,
  resizedPicture,
  rotatePicture,
  setPictureSide,
  setPictureWrap,
} from './pictureCommands';
import { imageFiles, isPicturePath } from './pasteDrop';

function selected(attrs: Partial<PictureAttrs> = {}) {
  const image = schema.nodes.image.create({ src: 'a.png', width: 200, height: 100, ...attrs });
  const doc = schema.nodes.doc.create(null, schema.nodes.paragraph.create(null, image));
  const base = EditorState.create({ doc, schema });
  return base.apply(base.tr.setSelection(NodeSelection.create(doc, 1)));
}
function after(state: EditorState, command: Command): PictureAttrs {
  let next = state;
  command(state, (tr) => {
    next = state.apply(tr);
  });
  return pictureAt(next)?.node.attrs as PictureAttrs;
}

describe('resizing by a handle', () => {
  const size = { width: 200, height: 100 };

  it('keeps the proportions from a corner', () => {
    expect(resizedPicture(size, 'se', 100, 0)).toEqual({ width: 300, height: 150 });
    expect(resizedPicture(size, 'nw', -20, -20)).toEqual({ width: 240, height: 120 });
  });

  it('frees them with Shift, and from a side', () => {
    expect(resizedPicture(size, 'se', 100, 0, true)).toEqual({ width: 300, height: 100 });
    expect(resizedPicture(size, 'e', 50, 40)).toEqual({ width: 250, height: 100 });
    expect(resizedPicture(size, 'n', 50, 40)).toEqual({ width: 200, height: 60 });
  });

  it('never goes below the smallest size', () => {
    const small = resizedPicture(size, 'se', -500, -500);
    expect(small.height).toBeCloseTo(7.2);
    expect(small.width).toBeCloseTo(14.4);
  });
});

describe('picture commands', () => {
  it('sets one side, the other following', () => {
    const attrs = after(selected(), setPictureSide('height', 50));
    expect([attrs.width, attrs.height]).toEqual([100, 50]);
  });

  it('rotates within a full turn', () => {
    expect(after(selected({ rotation: 270 }), rotatePicture(90)).rotation).toBe(0);
    expect(after(selected(), rotatePicture(-90)).rotation).toBe(270);
  });

  it('forgets its offset going back in line', () => {
    const attrs = after(selected({ wrap: 'square', x: 30, y: 12 }), setPictureWrap('inline'));
    expect([attrs.wrap, attrs.x, attrs.y]).toEqual(['inline', 0, 0]);
  });

  it('shrinks with the crop, and grows back without it', () => {
    const cropped = after(selected(), cropPicture({ top: 0.5, right: 0.25, bottom: 0, left: 0.25 }));
    expect([cropped.width, cropped.height]).toEqual([100, 50]);
    const restored = after(selected(cropped), cropPicture({ top: 0, right: 0, bottom: 0, left: 0 }));
    expect([restored.width, restored.height, restored.crop]).toEqual([200, 100, null]);
  });

  it('resets to its natural size', () => {
    const attrs = after(
      selected({ rotation: 90, crop: { top: 0.1, right: 0, bottom: 0, left: 0 } }),
      resetPicture({ width: 75, height: 75 }),
    );
    expect([attrs.width, attrs.height, attrs.rotation, attrs.crop]).toEqual([75, 75, 0, null]);
  });
});

describe('picture CSS', () => {
  const attrs = selected().selection.$from.nodeAfter?.attrs as PictureAttrs;

  it('makes the picture big enough to crop', () => {
    const { frame, image } = pictureDeclarations(
      { ...attrs, crop: { top: 0.5, right: 0.25, bottom: 0, left: 0.25 } },
      null,
    );
    expect(frame.width).toBe('200pt');
    expect(image).toMatchObject({ width: '400pt', height: '200pt', left: '-100pt', top: '-100pt' });
  });

  it('floats to the side nearer its offset', () => {
    const { frame } = pictureDeclarations({ ...attrs, wrap: 'square' }, 468);
    expect(frame.float).toBe('left');
  });

  it('lets a picture of unknown size be its own size', () => {
    expect(pictureDeclarations({ ...attrs, width: null, height: null }, null).frame).toEqual({});
  });
});

describe('dropped files', () => {
  it('knows a picture by its name', () => {
    expect(isPicturePath('/home/photo.JPG')).toBe(true);
    expect(isPicturePath('/home/notes.txt')).toBe(false);
  });

  it('picks the images out of what was dropped', () => {
    const png = new File([''], 'a.png', { type: 'image/png' });
    const text = new File([''], 'a.txt', { type: 'text/plain' });
    expect(imageFiles({ files: [png, text] } as unknown as DataTransfer)).toEqual([png]);
    expect(imageFiles(null)).toEqual([]);
  });
});
