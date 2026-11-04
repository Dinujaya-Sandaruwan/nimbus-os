// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentTrack, stop, usePlayerStore } from '@/stores/player';

import { drivingTracks } from '../features/driving/playlist';
import { CatalogueContext, type Catalogue } from '../shared/catalogue';
import { goTo, setNowPlaying, setPanel, setQuery } from '../shared/nav';
import { provideEngine } from '../shared/playback';

import { Shell } from './Shell';
import { fakeEngine, song } from './testing';

vi.mock('@/shell/window/WindowContext', () => {
  const controls = {
    id: 'win',
    focused: true,
    setTitle: vi.fn(),
    close: vi.fn(),
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    startDrag: vi.fn(),
    setCloseGuard: vi.fn(),
  };
  return { useWindow: () => controls };
});
vi.mock('@/shell/menubar/app-menus', () => ({ useAppMenus: vi.fn() }));

const mine = [song('Local One'), song('Local Two')];
const catalogue: Catalogue = {
  all: [...drivingTracks, ...mine],
  driving: drivingTracks,
  local: mine,
  byPath: new Map([...drivingTracks, ...mine].map((t) => [t.path, t])),
  folder: '/home/me/Music',
  loading: false,
};

let width = 1000;

function open() {
  return render(
    <CatalogueContext.Provider value={catalogue}>
      <Shell args={undefined} />
    </CatalogueContext.Provider>,
  );
}

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { get: () => width });
  Element.prototype.scrollIntoView = vi.fn();
  provideEngine(fakeEngine());
});

beforeEach(() => {
  width = 1000;
  localStorage.clear();
  goTo({ kind: 'driving' });
  setQuery('');
  setPanel(null);
  setNowPlaying(false);
});

afterEach(() => {
  cleanup();
  stop();
});

describe('Music', () => {
  it('opens on My Playlist with one way to start it all, shuffled', () => {
    open();
    fireEvent.click(screen.getAllByRole('button', { name: /shuffle play/i })[0]!);
    const state = usePlayerStore.getState();
    expect(state.queue).toHaveLength(drivingTracks.length);
    expect(state.shuffle).toBe(true);
    expect(currentTrack()).not.toBeNull();
  });

  it('plays a song on double-click, and stops when the app closes', () => {
    const { unmount } = open();
    goToPage('Songs');
    fireEvent.doubleClick(screen.getByText('Local Two'));
    expect(currentTrack()).not.toBeNull();
    unmount();
    expect(currentTrack()).toBeNull();
  });

  it('moves between pages from the sidebar and shows results while searching', () => {
    open();
    goToPage('My Music');
    expect(screen.getAllByText('Local One').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Two' } });
    expect(screen.getAllByText('Local Two').length).toBeGreaterThan(0);
    expect(screen.queryByText('Local One')).toBeNull();
  });

  it('gives a streamed song its player in the side column when wide', () => {
    open();
    fireEvent.click(screen.getAllByRole('button', { name: /shuffle play/i })[0]!);
    const rail = screen.getByRole('complementary');
    expect(rail.hasAttribute('data-stream')).toBe(true);
    expect(within(rail).getByRole('tab', { name: 'Up Next' })).toBeTruthy();
  });

  it('opens and closes the list under a streamed song, keeping its player', () => {
    open();
    fireEvent.click(screen.getAllByRole('button', { name: /shuffle play/i })[0]!);
    const queue = screen.getByRole('button', { name: 'Up Next' });
    const rail = screen.getByRole('complementary');
    expect(queue.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(rail).getByRole('button', { name: 'Close panel' }));
    expect(queue.getAttribute('aria-pressed')).toBe('false');
    expect(within(rail).queryByRole('tab', { name: 'Up Next' })).toBeNull();
    expect(screen.getByRole('complementary')).toBe(rail);
    fireEvent.click(queue);
    expect(within(rail).getByRole('tab', { name: 'Up Next' })).toBeTruthy();
  });

  it('keeps a streamed song on show in a strip when narrow, with no bottom bar', () => {
    width = 500;
    open();
    fireEvent.click(screen.getAllByRole('button', { name: /shuffle play/i })[0]!);
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
  });

  it('answers to the keyboard, except while typing', () => {
    const { container } = open();
    const app = container.firstElementChild!;
    fireEvent.keyDown(app, { code: 'Digit2', altKey: true });
    expect(screen.getAllByText('Local One').length).toBeGreaterThan(0);
    const before = usePlayerStore.getState().repeat;
    fireEvent.keyDown(app, { code: 'KeyR' });
    const after = usePlayerStore.getState().repeat;
    expect(after).not.toBe(before);
    fireEvent.keyDown(screen.getByRole('searchbox'), { code: 'KeyR' });
    expect(usePlayerStore.getState().repeat).toBe(after);
  });
});

function goToPage(name: string) {
  const sidebar = screen.getAllByRole('navigation', { name: 'Music' })[0]!;
  fireEvent.click(within(sidebar).getByRole('button', { name }));
}
