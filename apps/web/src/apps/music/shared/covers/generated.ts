/**
 * Covers for songs nothing else has a picture of. Each title always gets the
 * same design: a drawn motif on a colour pairing chosen by hand, with the name
 * set like a record sleeve, so the shelf looks curated rather than unfinished.
 */

const SIZE = 600;

/** Hash of a string, for choosing designs that never change between visits. */
export function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Paper, ink and a loud colour, in the spirit of printed sleeves. */
const PALETTES: readonly (readonly [paper: string, ink: string, loud: string])[] = [
  ['#10243e', '#f4e9d8', '#f26b3a'],
  ['#f4e9d8', '#1b1a17', '#d9412b'],
  ['#0f3b36', '#e9f2d0', '#f2b632'],
  ['#2a1033', '#fbe4dc', '#ff5d73'],
  ['#e8ded1', '#23303f', '#2f7f79'],
  ['#14161c', '#eceff4', '#5f8dff'],
  ['#b5341f', '#fbeedd', '#f6c445'],
  ['#21443a', '#f7ecd9', '#ee8434'],
  ['#f2c84b', '#20201d', '#c9371f'],
  ['#1c2b5a', '#eef0f7', '#f2a03d'],
  ['#ece6f4', '#2a2150', '#d84a7b'],
  ['#2b2b2b', '#f2efe9', '#c8d94a'],
];

function escapeXml(text: string): string {
  return text.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

type Motif = (seed: number, ink: string, loud: string) => string;

const MOTIFS: readonly Motif[] = [
  // A sun low over a horizon.
  (seed, ink, loud) => {
    const x = 170 + (seed % 260);
    const rays = Array.from({ length: 7 }, (_, i) => {
      const y = 330 + i * 12;
      return `<rect x="0" y="${y}" width="${SIZE}" height="${2 + i}" fill="${ink}" opacity=".85"/>`;
    }).join('');
    return `<circle cx="${x}" cy="300" r="128" fill="${loud}"/>${rays}`;
  },
  // Rings, like the grooves of a record.
  (seed, ink, loud) => {
    const x = 180 + (seed % 240);
    const y = 150 + ((seed >> 4) % 130);
    const rings = Array.from(
      { length: 6 },
      (_, i) =>
        `<circle cx="${x}" cy="${y}" r="${54 + i * 34}" fill="none" stroke="${ink}" stroke-width="3" opacity="${0.8 - i * 0.1}"/>`,
    ).join('');
    return `${rings}<circle cx="${x}" cy="${y}" r="38" fill="${loud}"/>`;
  },
  // Diagonal bands.
  (seed, ink, loud) => {
    const shift = seed % 90;
    const bands = Array.from({ length: 5 }, (_, i) => {
      const x = -120 + shift + i * 150;
      const fill = i % 2 ? ink : loud;
      return `<polygon points="${x},0 ${x + 62},0 ${x + 262},380 ${x + 200},380" fill="${fill}"/>`;
    }).join('');
    return bands;
  },
  // A grid of dots, one of them lit.
  (seed, ink, loud) => {
    const lit = seed % 30;
    const dots = Array.from({ length: 30 }, (_, i) => {
      const x = 80 + (i % 6) * 88;
      const y = 62 + Math.floor(i / 6) * 70;
      const lights = i === lit;
      return `<circle cx="${x}" cy="${y}" r="${lights ? 26 : 13}" fill="${lights ? loud : ink}"/>`;
    }).join('');
    return dots;
  },
  // Sound bars.
  (seed, ink, loud) => {
    const bars = Array.from({ length: 13 }, (_, i) => {
      const height = 50 + (hashOf(`${seed}:${i}`) % 260);
      const x = 54 + i * 39;
      const fill = i === seed % 13 ? loud : ink;
      return `<rect x="${x}" y="${360 - height}" width="24" height="${height}" rx="4" fill="${fill}"/>`;
    }).join('');
    return bars;
  },
  // Overlapping discs.
  (seed, ink, loud) => {
    const x = 170 + (seed % 90);
    return `<circle cx="${x}" cy="190" r="150" fill="${loud}"/><circle cx="${x + 170}" cy="190" r="150" fill="none" stroke="${ink}" stroke-width="5"/>`;
  },
];

/** Breaks a title into at most `lines` lines of about `width` characters. */
export function wrapTitle(title: string, width = 16, lines = 3): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of title.trim().split(/\s+/)) {
    if (line && `${line} ${word}`.length > width) {
      out.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) out.push(line);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  kept[lines - 1] = `${kept[lines - 1] ?? ''}…`;
  return kept;
}

/** A square cover as a data URI, the same every time for the same names. */
export function generatedCover(title: string, artist = ''): string {
  const seed = hashOf(`${title}\u0000${artist}`);
  const [paper, ink, loud] = PALETTES[seed % PALETTES.length] ?? ['#10243e', '#f4e9d8', '#f26b3a'];
  const motif = MOTIFS[(seed >> 8) % MOTIFS.length] ?? (() => '');
  const lines = wrapTitle(title || 'Untitled');
  const size = lines.some((l) => l.length > 12) ? 48 : 60;
  const bottom = artist ? 520 : 556;
  const text = lines
    .map(
      (line, i) =>
        `<text x="44" y="${bottom - (lines.length - 1 - i) * (size + 6)}" font-size="${size}" font-weight="700" letter-spacing="-1">${escapeXml(line)}</text>`,
    )
    .join('');
  const byline = artist
    ? `<text x="44" y="562" font-size="26" font-weight="500" opacity=".75">${escapeXml(artist.slice(0, 38))}</text>`
    : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">` +
    `<rect width="${SIZE}" height="${SIZE}" fill="${paper}"/>` +
    motif(seed >> 3, ink, loud) +
    `<g fill="${ink}" font-family="-apple-system,'Inter','Noto Sans Sinhala','Segoe UI',sans-serif">${text}${byline}</g>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** The cover's main colour, for when its picture cannot be read. */
export function generatedAccent(title: string, artist = ''): string {
  const palette = PALETTES[hashOf(`${title}\u0000${artist}`) % PALETTES.length];
  return palette?.[2] ?? '#f26b3a';
}

/** The smaller size of a YouTube thumbnail, for small covers and reading colours. */
export const smallThumbnail = (url: string): string =>
  url.replace(/\/hq720\.jpg$/, '/mqdefault.jpg');
