import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SettingsProps } from './Panels';
import { PLAIN_LOOK } from './pictureLook';
import { PlayerPanel } from './PlayerPanel';

const SETTINGS: SettingsProps = {
  speed: 1,
  onSpeed: vi.fn(),
  narrow: {
    volume: 1,
    onVolume: vi.fn(),
    onPrevious: undefined,
    onNext: undefined,
    hasChapters: false,
    onChapters: vi.fn(),
    canFloat: false,
    onFloat: vi.fn(),
  },
  look: PLAIN_LOOK,
  onLook: vi.fn(),
  loop: { a: null, b: null },
  onLoop: vi.fn(),
  sleep: null,
  sleepLeft: null,
  onSleep: vi.fn(),
  saving: false,
  onScreenshot: vi.fn(),
  onStats: vi.fn(),
  onHelp: vi.fn(),
  audioTracks: [],
  onAudioTrack: vi.fn(),
  audioDelay: 0,
  onAudioDelay: vi.fn(),
};

const panelOf = (panel: 'settings' | 'help') => (
  <PlayerPanel
    panel={panel}
    subtitleMenu={null}
    settings={SETTINGS}
    chapters={[]}
    time={0}
    onPickChapter={vi.fn()}
    onClose={vi.fn()}
  />
);

afterEach(cleanup);

describe('PlayerPanel', () => {
  it('keeps the title and Close outside the part that scrolls', () => {
    render(panelOf('settings'));
    const title = screen.getByRole('heading', { name: 'Settings', level: 2 });
    const scroller = screen.getByRole('heading', { name: 'Speed' }).closest('div[class*="Scroll"]');
    expect(scroller).not.toBeNull();
    expect(scroller?.contains(title)).toBe(false);
    expect(scroller?.contains(screen.getByRole('button', { name: 'Close' }))).toBe(false);
  });

  it('starts another panel at its top', () => {
    const { rerender } = render(panelOf('settings'));
    const before = screen.getByRole('heading', { name: 'Speed' }).parentElement?.parentElement;
    if (before) before.scrollTop = 200;
    rerender(panelOf('help'));
    const after = screen.getByRole('heading', { name: 'Keyboard keys' }).parentElement
      ?.nextElementSibling;
    expect(after).not.toBe(before);
    expect(after?.scrollTop).toBe(0);
  });
});
