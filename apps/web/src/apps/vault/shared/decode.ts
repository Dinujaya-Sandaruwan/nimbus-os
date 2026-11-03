/**
 * Bytes to text and back. Editing works on text with plain newlines, and
 * saving puts back the line ends and byte-order mark the file came with. A
 * file that isn't valid UTF-8 can't be decoded without losing bytes, so it's
 * refused, and never written over.
 */

const BOM = String.fromCodePoint(0xfeff);

export interface DecodedNote {
  text: string;
  eol: '\n' | '\r\n';
  bom: boolean;
}

export function decodeNote(bytes: Uint8Array): DecodedNote | null {
  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
  const bom = raw.startsWith(BOM);
  const body = bom ? raw.slice(1) : raw;
  const crlf = body.match(/\r\n/g)?.length ?? 0;
  const lf = (body.match(/\n/g)?.length ?? 0) - crlf;
  return {
    text: body.replace(/\r\n?/g, '\n'),
    eol: crlf > lf ? '\r\n' : '\n',
    bom,
  };
}

export function encodeNote(text: string, like: Pick<DecodedNote, 'eol' | 'bom'>): string {
  const body = like.eol === '\n' ? text : text.replace(/\n/g, like.eol);
  return like.bom ? BOM + body : body;
}
