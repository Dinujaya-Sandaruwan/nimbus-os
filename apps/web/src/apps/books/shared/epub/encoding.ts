/** Text in whatever encoding the book's author ended up saving it in. */

function declaredCharset(bytes: Uint8Array): string | null {
  // ASCII-compatible encodings declare themselves in the first few hundred bytes.
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  const xml = /<\?xml[^>]*encoding\s*=\s*["']([\w.:-]+)["']/i.exec(head);
  if (xml?.[1]) return xml[1];
  const meta = /<meta[^>]*charset\s*=\s*["']?([\w.:-]+)/i.exec(head);
  return meta?.[1] ?? null;
}

function tryDecode(bytes: Uint8Array, label: string, fatal: boolean): string | null {
  try {
    return new TextDecoder(label, { fatal }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Decodes a book's text file: a byte order mark wins, then valid UTF-8, then
 * the encoding it declares, and finally Windows-1252, which never fails.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return tryDecode(bytes.subarray(2), 'utf-16le', false) ?? '';
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return tryDecode(bytes.subarray(2), 'utf-16be', false) ?? '';
  }
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const body = bytes.subarray(start);
  const declared = declaredCharset(body);
  const utf8 = /^utf-?8$/i.test(declared ?? 'utf-8');
  if (utf8) {
    const text = tryDecode(body, 'utf-8', true);
    if (text !== null) return text;
  } else if (declared) {
    const text = tryDecode(body, declared, false);
    if (text !== null) return text;
  }
  return tryDecode(body, 'windows-1252', false) ?? '';
}
