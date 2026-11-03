import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SubtitlesState } from '../features/subtitles/useSubtitles';
import { usePrefs } from '../shared/prefs';

import { runSubtitleKey } from './subtitleKeys';

const setDelay = vi.fn();
const cycle = vi.fn(() => 'Subtitles: Some language');

const subtitles = (active: SubtitlesState['active']) => ({ active, delay: 0, cycle, setDelay });
const ON = { id: 'one' } as SubtitlesState['active'];

beforeEach(() => {
  setDelay.mockReset();
  usePrefs.setState({ subtitleSize: 1 });
});

describe('runSubtitleKey', () => {
  it('changes the size while subtitles are on', () => {
    expect(runSubtitleKey({ kind: 'subtitleSize', by: 0.1 }, subtitles(ON))).toBe(
      'Subtitle size 110%',
    );
    expect(usePrefs.getState().subtitleSize).toBeCloseTo(1.1);
  });

  it("says subtitles are off rather than change what can't be seen", () => {
    expect(runSubtitleKey({ kind: 'subtitleSize', by: 0.1 }, subtitles(null))).toBe(
      'Subtitles are off',
    );
    expect(usePrefs.getState().subtitleSize).toBe(1);
    expect(runSubtitleKey({ kind: 'subtitleDelay', by: 0.25 }, subtitles(null))).toBe(
      'Subtitles are off',
    );
    expect(setDelay).not.toHaveBeenCalled();
  });

  it('turns them on and round whether they are off or not', () => {
    expect(runSubtitleKey({ kind: 'subtitles' }, subtitles(null))).toBe('Subtitles: Some language');
  });

  it('leaves other keys to the player', () => {
    expect(runSubtitleKey({ kind: 'next' }, subtitles(ON))).toBeNull();
  });
});
