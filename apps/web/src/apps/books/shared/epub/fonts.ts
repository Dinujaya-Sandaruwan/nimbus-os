/** Embedded fonts scrambled by the publisher: not encryption, only a nuisance. */

async function sha1(text: string): Promise<Uint8Array | null> {
  // Absent on pages not served securely, where such a font just falls back.
  const subtle = globalThis.crypto.subtle as SubtleCrypto | undefined;
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-1', new TextEncoder().encode(text));
  return new Uint8Array(digest);
}

function adobeKey(identifier: string): Uint8Array | null {
  const hex = identifier.replace(/^urn:uuid:/i, '').replace(/[^0-9a-f]/gi, '');
  if (hex.length !== 32) return null;
  const key = new Uint8Array(16);
  for (let i = 0; i < 16; i++) key[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return key;
}

/** The real font, or null when it can't be recovered (the book's text is unaffected). */
export async function deobfuscateFont(
  bytes: Uint8Array,
  scheme: 'idpf' | 'adobe',
  identifier: string,
): Promise<Uint8Array | null> {
  const key =
    scheme === 'idpf' ? await sha1(identifier.replace(/\s/g, '')) : adobeKey(identifier);
  if (!key) return null;
  const length = scheme === 'idpf' ? 1040 : 1024;
  const out = bytes.slice();
  for (let i = 0; i < Math.min(length, out.length); i++) {
    out[i] = (out[i] ?? 0) ^ (key[i % key.length] ?? 0);
  }
  return out;
}
