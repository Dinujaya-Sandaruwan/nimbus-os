/**
 * A PDF made of pictures of the pages, one JPEG covering each: what
 * Export › Create PDF writes. JPEGs go into a PDF as they are (DCTDecode),
 * so the file is written here without a PDF library. Each page's words lie
 * over its picture as invisible text, so they can be found and selected.
 */

/** A word to lay over a page's picture, in points from the page's bottom left. */
export interface PdfWord {
  text: string;
  x: number;
  y: number;
  size: number;
  /** Percent of its Helvetica width that makes it as wide as on the page. */
  stretch: number;
}

export interface PdfPagePicture {
  /** The page's size, in points. */
  width: number;
  height: number;
  /** A JPEG of the whole page. */
  jpeg: Uint8Array;
  /** The JPEG's size, in pixels. */
  pixelWidth: number;
  pixelHeight: number;
  /** What can be selected on the page. */
  words?: readonly PdfWord[];
}

export interface PdfFileInfo {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  created?: Date;
}

const encoder = new TextEncoder();
const number = (value: number) => String(Math.round(value * 100) / 100);

/** Text in a PDF string, as UTF-16 so any script comes through. */
function textString(value: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < value.length; i++)
    hex += value.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  return `<${hex}>`;
}

/** Characters Windows' encoding has above Latin-1's, by their code in it. */
const WIN_ANSI: Readonly<Record<string, number>> = {
  '€': 0x80,
  '‚': 0x82,
  ƒ: 0x83,
  '„': 0x84,
  '…': 0x85,
  '†': 0x86,
  '‡': 0x87,
  ˆ: 0x88,
  '‰': 0x89,
  Š: 0x8a,
  '‹': 0x8b,
  Œ: 0x8c,
  Ž: 0x8e,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '˜': 0x98,
  '™': 0x99,
  š: 0x9a,
  '›': 0x9b,
  œ: 0x9c,
  ž: 0x9e,
  Ÿ: 0x9f,
};

/**
 * A word in the one font every PDF reader has, or null when it has
 * characters outside it: those words stay in the picture only. Embedding a
 * font for them would risk readers refusing the file for an invisible layer.
 */
function winAnsi(text: string): string | null {
  let hex = '';
  for (const char of text) {
    const code = char.charCodeAt(0);
    const byte =
      (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) ? code : WIN_ANSI[char];
    if (byte === undefined) return null;
    hex += byte.toString(16).toUpperCase().padStart(2, '0');
  }
  return `<${hex}>`;
}

/** Text drawn in mode 3, which puts it on the page without painting it. */
function invisibleText(words: readonly PdfWord[]): string {
  const lines = words.flatMap((word) => {
    const hex = winAnsi(word.text);
    if (!hex) return [];
    const { x, y, size, stretch } = word;
    return [
      `/Word ${number(size)} Tf ${number(stretch)} Tz 1 0 0 1 ${number(x)} ${number(y)} Tm ${hex} Tj`,
    ];
  });
  return lines.length ? `\nBT 3 Tr\n${lines.join('\n')}\nET` : '';
}

/** A PDF date, such as D:20260929103000Z. */
function pdfDate(date: Date): string {
  const iso = date.toISOString();
  return `(D:${iso.slice(0, 19).replace(/[-T:]/g, '')}Z)`;
}

function infoDictionary(info: PdfFileInfo): string {
  const entries: string[] = ['/Producer (Nimbus Writer)', '/Creator (Nimbus Writer)'];
  if (info.title) entries.push(`/Title ${textString(info.title)}`);
  if (info.author) entries.push(`/Author ${textString(info.author)}`);
  if (info.subject) entries.push(`/Subject ${textString(info.subject)}`);
  if (info.keywords) entries.push(`/Keywords ${textString(info.keywords)}`);
  if (info.created) entries.push(`/CreationDate ${pdfDate(info.created)}`);
  return `<< ${entries.join(' ')} >>`;
}

export function picturePdf(pages: readonly PdfPagePicture[], info: PdfFileInfo = {}): Uint8Array {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, ...parts: (string | Uint8Array)[]) => {
    offsets[id] = length;
    push(`${String(id)} 0 obj\n`);
    parts.forEach(push);
    push('\nendobj\n');
  };

  // The second line's high bytes mark the file as binary for tools that check.
  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Objects 1 to 4 are the catalogue, the page tree, the info and the font; each page takes three after them.
  const pageId = (index: number) => 5 + index * 3;
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = pages.map((_, index) => `${String(pageId(index))} 0 R`).join(' ');
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${String(pages.length)} >>`);
  object(3, infoDictionary(info));
  object(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  pages.forEach((page, index) => {
    const id = pageId(index);
    const [width, height] = [number(page.width), number(page.height)];
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}]`,
      ` /Resources << /Font << /Word 4 0 R >> /XObject << /Page ${String(id + 2)} 0 R >> >> /Contents ${String(id + 1)} 0 R >>`,
    );
    const draw = `q ${width} 0 0 ${height} 0 0 cm /Page Do Q${invisibleText(page.words ?? [])}`;
    object(id + 1, `<< /Length ${String(draw.length)} >>\nstream\n${draw}\nendstream`);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${String(page.pixelWidth)} /Height ${String(page.pixelHeight)}`,
      ` /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${String(page.jpeg.length)} >>\nstream\n`,
      page.jpeg,
      '\nendstream',
    );
  });

  const xref = length;
  const size = offsets.length;
  push(`xref\n0 ${String(size)}\n0000000000 65535 f \n`);
  for (let id = 1; id < size; id++)
    push(`${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`);
  push(
    `trailer\n<< /Size ${String(size)} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`,
  );

  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}
