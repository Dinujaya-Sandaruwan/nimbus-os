/**
 * A PDF of whole-page pictures, written by hand: JPEG data goes in as it
 * is, so no PDF library is needed. Objects 1 to 3 are the catalog, the page
 * list and the file's info; each page then takes three.
 */

export interface PdfPagePicture {
  /** The page's size, in points. */
  width: number;
  height: number;
  jpeg: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
}

export interface PdfFileInfo {
  title?: string;
  created?: Date;
}

const encoder = new TextEncoder();

/** A PDF literal string: only ASCII kept, with its specials escaped. */
function pdfString(text: string): string {
  const ascii = [...text].map((char) => (char.charCodeAt(0) < 127 ? char : '?')).join('');
  return `(${ascii.replace(/[\\()]/g, (char) => `\\${char}`)})`;
}

function pdfDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `D:${String(date.getUTCFullYear())}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

export function picturePdf(pages: readonly PdfPagePicture[], info: PdfFileInfo = {}): Uint8Array {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, body: string) => {
    offsets[id] = size;
    put(`${String(id)} 0 obj\n${body}\nendobj\n`);
  };

  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const pageIds = pages.map((_, index) => 4 + index * 3);
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(
    2,
    `<< /Type /Pages /Count ${String(pages.length)} /Kids [${pageIds.map((id) => `${String(id)} 0 R`).join(' ')}] >>`,
  );
  const parts = ['/Producer (Nimbus Sheets)'];
  if (info.title) parts.push(`/Title ${pdfString(info.title)}`);
  if (info.created) parts.push(`/CreationDate (${pdfDate(info.created)})`);
  object(3, `<< ${parts.join(' ')} >>`);

  pages.forEach((page, index) => {
    const id = pageIds[index]!;
    const width = String(page.width);
    const height = String(page.height);
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Page ${String(id + 2)} 0 R >> >> /Contents ${String(id + 1)} 0 R >>`,
    );
    const draw = `q ${width} 0 0 ${height} 0 0 cm /Page Do Q`;
    object(id + 1, `<< /Length ${String(draw.length)} >>\nstream\n${draw}\nendstream`);
    offsets[id + 2] = size;
    put(
      `${String(id + 2)} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${String(page.pixelWidth)} /Height ${String(page.pixelHeight)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${String(page.jpeg.length)} >>\nstream\n`,
    );
    put(page.jpeg);
    put('\nendstream\nendobj\n');
  });

  const xref = size;
  const count = 3 + pages.length * 3 + 1;
  put(`xref\n0 ${String(count)}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++)
    put(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  put(
    `trailer\n<< /Size ${String(count)} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`,
  );

  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
