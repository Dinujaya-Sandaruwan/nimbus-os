/** How the analyser's frequencies are shared out between the visualizer's bars. */
const BARS = 48;
const LOWEST = 40;
const HIGHEST = 16000;

/** Bins of the analyser for each bar, spaced the way ears hear pitch. */
export function barRanges(bins: number, sampleRate: number, bars = BARS): [number, number][] {
  const hertzPerBin = sampleRate / 2 / bins;
  const ratio = Math.pow(HIGHEST / LOWEST, 1 / bars);
  return Array.from({ length: bars }, (_, i) => {
    const from = Math.floor((LOWEST * ratio ** i) / hertzPerBin);
    const to = Math.floor((LOWEST * ratio ** (i + 1)) / hertzPerBin);
    return [Math.min(bins - 1, from), Math.min(bins, Math.max(from + 1, to))];
  });
}
