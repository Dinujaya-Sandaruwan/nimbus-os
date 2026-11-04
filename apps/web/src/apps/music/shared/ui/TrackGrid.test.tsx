import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Track } from '@/stores/player';

import { clearUnplayable, markUnplayable } from '../store';

import { TrackGrid } from './TrackGrid';

const track: Track = {
  path: 'youtube:abc',
  title: 'Made Up Song',
  artist: 'Made Up Singer',
  album: 'My Playlist',
};

describe('TrackGrid', () => {
  afterEach(() => {
    cleanup();
    clearUnplayable('abc');
  });

  it('names the singer of a song that plays', () => {
    render(<TrackGrid tracks={[track]} />);
    expect(screen.getByText('Made Up Singer')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('offers YouTube for a song its owner keeps there', () => {
    markUnplayable('abc', 150);
    render(<TrackGrid tracks={[track]} />);
    expect(screen.getByText(/Can’t play here/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /YouTube/ }).getAttribute('href')).toBe(
      'https://www.youtube.com/watch?v=abc',
    );
  });
});
