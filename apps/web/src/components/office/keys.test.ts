import { describe, expect, it } from 'vitest';

import { keyLabel, screenTip } from './keys';

describe('Office key labels', () => {
  it('write key specs as the ribbon shows them', () => {
    expect(keyLabel('Mod-Shift-z')).toBe('Ctrl+Shift+Z');
    expect(keyLabel('Mod--')).toBe('Ctrl+-');
    expect(keyLabel('Alt-ArrowUp')).toBe('Alt+Up');
  });

  it('put the shortcut and the sentence in a ScreenTip', () => {
    expect(screenTip('Bold')).toBe('Bold');
    expect(screenTip('Bold', 'Mod-b')).toBe('Bold (Ctrl+B)');
    expect(screenTip('Bold', 'Mod-b', 'Make your text bold.')).toBe(
      'Bold (Ctrl+B)\nMake your text bold.',
    );
  });
});
