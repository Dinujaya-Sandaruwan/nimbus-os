import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { isSourceMode } from './extensions';

describe('isSourceMode', () => {
  it('reads a session kept from before a hot update as not in Source', () => {
    expect(isSourceMode(EditorState.create({ doc: 'text' }))).toBe(false);
  });
});
