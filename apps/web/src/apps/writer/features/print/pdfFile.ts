/**
 * A PDF made of pictures of the pages, one JPEG covering each: what
 * Export › Create PDF writes. JPEGs go into a PDF as they are (DCTDecode),
 * so the file is written here without a PDF library.
 */

export interface PdfPagePicture {
  /** The page's size, in points. */
  width: number;
  height: number;
  /** A JPEG of the whole page. */
  jpeg: Uint8Array;
  /** The JPEG's size, in pixels. */
  pixelWidth: number;
  pixelHeight: number;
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

  // Objects 1 to 3 are the catalogue, the page tree and the info; each page takes three after them.
  const pageId = (index: number) => 4 + index * 3;
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = pages.map((_, index) => `${String(pageId(index))} 0 R`).join(' ');
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${String(pages.length)} >>`);
  object(3, infoDictionary(info));
  pages.forEach((page, index) => {
    const id = pageId(index);
    const [width, height] = [number(page.width), number(page.height)];
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}]`,
      ` /Resources << /XObject << /Page ${String(id + 2)} 0 R >> >> /Contents ${String(id + 1)} 0 R >>`,
    );
    const draw = `q ${width} 0 0 ${height} 0 0 cm /Page Do Q`;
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
