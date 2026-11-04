// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { currentTrack, playTracks, stop, usePlayerStore } from '@/stores/player';

import { fakeEngine, song } from '../../app/testing';
import { playOptions, provideEngine } from '../../shared/playback';

import { QueuePanel } from './QueuePanel';

const songs = [song('One'), song('Two'), song('Three'), song('Four')];

const titles = () => {
  const { queue, order } = usePlayerStore.getState();
  return order.map((i) => queue[i]?.title);
};

function openMenuOn(title: string) {
  const row = screen.getByText(title).closest('li');
  if (!row) throw new Error(`No row for ${title}`);
  fireEvent.contextMenu(row);
  const entries = useContextMenu.getState().menu?.entries ?? [];
  return (label: string) => {
    const entry = entries.find((e) => 'label' in e && e.label === label);
    if (!entry || !('onSelect' in entry)) throw new Error(`No ${label} in the menu`);
    return entry;
  };
}

beforeAll(() => provideEngine(fakeEngine()));

beforeEach(() => {
  usePlayerStore.setState({ shuffle: false });
  playTracks(songs, 0, playOptions());
  render(<QueuePanel />);
});

afterEach(() => {
  cleanup();
  stop();
  useContextMenu.getState().close();
});

describe('a queue row’s menu', () => {
  it('pulls a waiting song up instead of adding a second copy', () => {
    openMenuOn('Four')('Play Next').onSelect?.();
    expect(titles()).toEqual(['One', 'Four', 'Two', 'Three']);
  });

  it('has nothing to do for the song already next', () => {
    expect(openMenuOn('Two')('Play Next').disabled).toBe(true);
  });

  it('skips to the song, keeping the queue', () => {
    openMenuOn('Three')('Play').onSelect?.();
    expect(currentTrack()?.title).toBe('Three');
    expect(titles()).toEqual(['One', 'Two', 'Three', 'Four']);
  });

  it('takes the song off the queue', () => {
    openMenuOn('Three')('Remove from Queue').onSelect?.();
    expect(titles()).toEqual(['One', 'Two', 'Four']);
  });
});
