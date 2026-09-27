/** Shared drawing helpers for the histogram and curve graphs. */

export type GraphColor = 'r' | 'g' | 'b' | null;

export const GRAPH_COLORS: Record<'r' | 'g' | 'b', string> = {
  r: '#e5484d',
  g: '#30a46c',
  b: '#3e63dd',
};

/** An SVG path of the counts in a width×height box, scaled to the tallest bar. */
export function histogramPath(counts: Uint32Array, width: number, height: number): string {
  // Scale to a high percentile rather than the maximum, so one spike (a
  // flat background) doesn't flatten everything else.
  const sorted = Array.from(counts).sort((a, b) => a - b);
  const top = Math.max(1, sorted[Math.floor(sorted.length * 0.98)] ?? 1);
  let path = `M0 ${height}`;
  for (let i = 0; i < 256; i += 1) {
    const x = (i / 255) * width;
    const y = height - Math.min(1, (counts[i] ?? 0) / top) * height;
    path += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${path} L${width} ${height} Z`;
}
