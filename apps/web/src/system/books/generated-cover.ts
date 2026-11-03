/**
 * A cover for a book that has none, set from its title and author. Original
 * designs: a few plain layouts, chosen and coloured by a hash of the title, so
 * a book always looks the same and neighbours on a shelf look different.
 */
const WIDTH = 400;
const HEIGHT = 600;
const MAX_TITLE = 90;
const MAX_AUTHOR = 42;
/** Rough width of a character in these faces, in ems. */
const SERIF_WIDTH = 0.53;
const SANS_WIDTH = 0.56;

/** FNV-1a: quick, and spreads similar titles apart. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (const char of text) {
    value ^= char.codePointAt(0) ?? 0;
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function clip(text: string, length: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length - 1).trimEnd()}…` : clean;
}

/** Breaks text into lines of at most `length` characters, longer words on their own. */
function wrap(text: string, length: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + word.length + 1 > length) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

interface Fit {
  lines: string[];
  size: number;
}

/** The line breaks that let the title be set largest inside a box. */
function fitTitle(title: string, box: { width: number; height: number }, em: number): Fit {
  const lineHeight = 1.14;
  let best: Fit = { lines: [title], size: 0 };
  let bestScore = 0;
  for (let length = 6; length <= 30; length++) {
    const lines = wrap(title, length);
    const longest = Math.max(...lines.map((line) => line.length));
    const size = Math.min(
      72,
      box.width / (longest * em),
      box.height / (lines.length * lineHeight),
    );
    // A little smaller beats a title stacked a word at a time.
    const score = size / lines.length ** 0.2;
    if (score > bestScore) {
      best = { lines, size };
      bestScore = score;
    }
  }
  return best;
}

interface Palette {
  ground: string;
  ink: string;
  accent: string;
  soft: string;
}

function palette(seed: number): Palette {
  const hue = seed % 360;
  const accent = (hue + 28 + ((seed >>> 9) % 40)) % 360;
  if ((seed >>> 3) % 4 === 0) {
    // One in four is a pale paper cover; the rest are deep cloth.
    return {
      ground: `hsl(${hue} 32% 89%)`,
      ink: `hsl(${hue} 48% 18%)`,
      accent: `hsl(${accent} 52% 42%)`,
      soft: `hsl(${hue} 30% 80%)`,
    };
  }
  return {
    ground: `hsl(${hue} 42% 21%)`,
    ink: `hsl(${hue} 34% 92%)`,
    accent: `hsl(${accent} 46% 60%)`,
    soft: `hsl(${hue} 40% 29%)`,
  };
}

interface Layout {
  /** Shapes behind the type. */
  art: (colours: Palette) => string;
  box: { x: number; y: number; width: number; height: number };
  align: 'start' | 'middle';
  /** Where the box's text starts: its top or its vertical centre. */
  block: 'top' | 'middle';
  authorY: number;
}

const LAYOUTS: [Layout, ...Layout[]] = [
  {
    // A block of colour above the title.
    art: ({ accent }) =>
      `<rect x="0" y="0" width="${WIDTH}" height="150" fill="${accent}"/>` +
      `<rect x="44" y="176" width="52" height="4" fill="${accent}"/>`,
    box: { x: 44, y: 204, width: 312, height: 270 },
    align: 'start',
    block: 'top',
    authorY: 544,
  },
  {
    // A ruled frame around a centred title.
    art: ({ accent }) =>
      `<rect x="26" y="26" width="348" height="548" fill="none" stroke="${accent}" stroke-width="3"/>` +
      `<rect x="36" y="36" width="328" height="528" fill="none" stroke="${accent}" stroke-width="1"/>` +
      `<path d="M200 464l9 9-9 9-9-9z" fill="${accent}"/>`,
    box: { x: 66, y: 88, width: 268, height: 350 },
    align: 'middle',
    block: 'middle',
    authorY: 524,
  },
  {
    // Rings rising from a corner, under the title.
    art: ({ accent, soft }) =>
      `<circle cx="400" cy="600" r="300" fill="${soft}"/>` +
      [90, 150, 210, 270]
        .map(
          (r) =>
            `<circle cx="400" cy="600" r="${r}" fill="none" stroke="${accent}" stroke-width="2.5"/>`,
        )
        .join(''),
    box: { x: 40, y: 54, width: 320, height: 250 },
    align: 'start',
    block: 'top',
    authorY: 556,
  },
  {
    // A field of dots along the foot of the cover.
    art: ({ accent }) => {
      let dots = '';
      for (let row = 0; row < 7; row++) {
        for (let column = 0; column < 11; column++) {
          const r = 1.5 + (row * 3.6) / 6;
          dots += `<circle cx="${40 + column * 32}" cy="${336 + row * 30}" r="${r}"/>`;
        }
      }
      return `<g fill="${accent}">${dots}</g>`;
    },
    box: { x: 40, y: 56, width: 320, height: 240 },
    align: 'start',
    block: 'top',
    authorY: 578,
  },
];

/** A data URL of an SVG cover, in a book's proportions. */
export function generatedCover(title: string, author?: string): string {
  const name = clip(title, MAX_TITLE) || 'Untitled';
  const seed = hash(name);
  const colours = palette(seed);
  const layout = LAYOUTS[(seed >>> 12) % LAYOUTS.length] ?? LAYOUTS[0];
  const serif = ((seed >>> 16) & 1) === 0;
  const em = serif ? SERIF_WIDTH : SANS_WIDTH;
  const face = serif
    ? "Georgia,'Times New Roman',serif"
    : "'Helvetica Neue',Helvetica,Arial,sans-serif";
  const weight = serif ? 400 : 700;

  const { box, align } = layout;
  const { lines, size } = fitTitle(name, box, em);
  const leading = size * 1.14;
  const textX = align === 'middle' ? box.x + box.width / 2 : box.x;
  const textTop = layout.block === 'middle' ? box.y + (box.height - leading * lines.length) / 2 : box.y;
  const titleLines = lines
    .map(
      (line, index) =>
        `<text x="${textX}" y="${(textTop + size * 0.95 + index * leading).toFixed(1)}" font-size="${size.toFixed(1)}">${escapeXml(line)}</text>`,
    )
    .join('');

  const writer = author ? clip(author, MAX_AUTHOR) : '';
  const writerSize = Math.min(19, box.width / (Math.max(writer.length, 1) * 0.68));
  const byline = writer
    ? `<text x="${textX}" y="${layout.authorY}" font-size="${writerSize.toFixed(1)}" letter-spacing="1.6" fill="${colours.ink}" font-family="'Helvetica Neue',Helvetica,Arial,sans-serif">${escapeXml(writer.toUpperCase())}</text>`
    : '';

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${colours.ground}"/>` +
    layout.art(colours) +
    `<g text-anchor="${align}" fill="${colours.ink}" font-family="${face}" font-weight="${weight}">${titleLines}${byline}</g>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
