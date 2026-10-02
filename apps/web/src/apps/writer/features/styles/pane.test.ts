import { describe, expect, it } from 'vitest';

import { defaultStyles } from '../../shared/model/styles';

import { kindMark, paneStyles } from './pane';

describe('paneStyles', () => {
  const styles = defaultStyles();
  const ids = (shown: string[]) => paneStyles(styles, new Set(shown)).map((style) => style.id);

  it('lists the recommended styles in Word’s order, without character halves', () => {
    const list = ids(['Normal']);
    expect(list.slice(0, 4)).toEqual(['Normal', 'NoSpacing', 'Heading1', 'Heading2']);
    expect(list).toContain('Strong');
    expect(list).not.toContain('Heading1Char');
    expect(list).not.toContain('DefaultParagraphFont');
  });

  it('lists a style hidden until used once the document uses it', () => {
    expect(ids(['Normal'])).not.toContain('Heading3');
    expect(ids(['Normal', 'Heading3'])).toContain('Heading3');
    expect(ids(['FootnoteText'])).toContain('FootnoteText');
  });

  it('marks each style’s kind', () => {
    const { Heading1, Normal, Strong } = styles.byId;
    if (!Heading1 || !Normal || !Strong) throw new Error('built in');
    expect(kindMark(Heading1, true)).toBe('¶a');
    expect(kindMark(Heading1, false)).toBe('¶');
    expect(kindMark(Normal, true)).toBe('¶');
    expect(kindMark(Strong, true)).toBe('a');
  });
});
