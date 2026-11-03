import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PLAIN_SUBTITLES, usePrefs } from '../../shared/prefs';

import { SubtitleMenu } from './SubtitleMenu';
import type { SubtitlesState } from './useSubtitles';

const setDelay = vi.fn();

const menu = (delay = 0) => (
  <SubtitleMenu
    subtitles={
      {
        sources: [],
        active: null,
        loading: null,
        second: null,
        secondLoading: null,
        delay,
        problem: null,
        select: vi.fn(),
        selectSecond: vi.fn(),
        setDelay,
        addFile: vi.fn(),
        addPath: vi.fn(),
      } as unknown as SubtitlesState
    }
    windowId="w1"
  />
);

const reset = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Reset' });

beforeEach(() => {
  setDelay.mockReset();
  usePrefs.setState(PLAIN_SUBTITLES);
});
afterEach(cleanup);

describe('SubtitleMenu', () => {
  it('has nothing to reset to begin with', () => {
    render(menu());
    expect(reset().disabled).toBe(true);
  });

  it('counts a size stepped away and back as untouched', () => {
    usePrefs.setState({ subtitleSize: 0.8 + 0.1 + 0.1 });
    render(menu());
    expect(reset().disabled).toBe(true);
  });

  it('puts how they look and their timing back', () => {
    usePrefs.setState({ subtitleColor: 'cyan', subtitleLift: 0.2, subtitleFont: 'serif' });
    render(menu(1.5));
    fireEvent.click(reset());
    const prefs = usePrefs.getState();
    expect(prefs.subtitleColor).toBe('white');
    expect(prefs.subtitleLift).toBe(0);
    expect(prefs.subtitleFont).toBe('system');
    expect(setDelay).toHaveBeenCalledWith(0);
  });

  it('leaves which language is on alone', () => {
    usePrefs.setState({ subtitleLanguage: 'si', subtitleColor: 'cyan' });
    render(menu());
    fireEvent.click(reset());
    expect(usePrefs.getState().subtitleLanguage).toBe('si');
  });

  it('greys out the Box row unless there is a box', () => {
    render(menu());
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Box: more' }).disabled).toBe(
      true,
    );
  });
});
