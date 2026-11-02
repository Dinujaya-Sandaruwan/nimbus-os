import { describe, expect, it, vi } from 'vitest';

vi.mock('@/system/fs', () => ({ fs: {} }));

import { browsable, parentFolder } from './media-browser';

const entry = (name: string) => ({ name, path: `/d/${name}`, size: 1 });

describe('Media Browser listing', () => {
  it('shows folders first, then media by natural name, hiding the rest', () => {
    const listed = browsable(
      [
        entry('clip10.mp4'),
        entry('clip2.mp4'),
        entry('notes.txt'),
        entry('.hidden.mp4'),
        entry('Shots'),
      ],
      (e) => e.name === 'Shots',
    );
    expect(listed.map((e) => e.name)).toEqual(['Shots', 'clip2.mp4', 'clip10.mp4']);
    expect(listed[0]?.folder).toBe(true);
  });

  it('keeps audio and pictures, which can go on a timeline too', () => {
    const listed = browsable([entry('a.wav'), entry('b.png')], () => false);
    expect(listed.map((e) => e.name)).toEqual(['a.wav', 'b.png']);
  });

  it('knows where up is and when there is no more of it', () => {
    expect(parentFolder('/home/user')).toBe('/home');
    expect(parentFolder('/home')).toBe('/');
    expect(parentFolder('/')).toBeNull();
  });
});
