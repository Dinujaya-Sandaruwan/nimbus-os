import type { PlayerAction } from '../features/player/keys';
import { delayLabel } from '../features/subtitles/tracks';
import type { SubtitlesState } from '../features/subtitles/useSubtitles';
import { usePrefs } from '../shared/prefs';

const SIZE = { min: 0.5, max: 2.5 };

const OFF = 'Subtitles are off';

/** Carries out a key meant for the subtitles, and gives what to say about it. */
export function runSubtitleKey(
  action: PlayerAction,
  {
    active,
    delay,
    cycle,
    setDelay,
  }: Pick<SubtitlesState, 'active' | 'delay' | 'cycle' | 'setDelay'>,
): string | null {
  if (action.kind === 'subtitles') return cycle();
  if (action.kind === 'subtitleDelay') {
    if (active === null) return OFF;
    const after = delay + action.by;
    setDelay(after);
    return `Subtitles: ${delayLabel(after)}`;
  }
  if (action.kind === 'subtitleSize') {
    if (active === null) return OFF;
    const prefs = usePrefs.getState();
    const after = Math.min(SIZE.max, Math.max(SIZE.min, prefs.subtitleSize + action.by));
    prefs.update({ subtitleSize: after });
    return `Subtitle size ${String(Math.round(after * 100))}%`;
  }
  return null;
}
