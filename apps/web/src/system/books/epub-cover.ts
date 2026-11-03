/**
 * Finds the cover image inside an EPUB. Only the few entries needed are
 * inflated, so this stays quick for a large book. The pack tool has its own
 * copy of these rules (tools/image/scripts/books.mjs), since it runs in Node
 * without this project's module paths.
 */
import { strFromU8, unzipSync } from 'fflate';

export interface ExtractedImage {
  data: Uint8Array;
  type: string;
}

/** An image bigger than this isn't a cover. */
const MAX_IMAGE = 32 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  avif: 'image/avif',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
};

interface ManifestItem {
  id: string;
  href: string;
  type: string;
  properties: string;
}

function attributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const name = match[1];
    if (name) found[name.toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return found;
}

/** Every start tag with this local name, whatever namespace prefix it wears. */
function tags(xml: string, name: string): Record<string, string>[] {
  const pattern = new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>`, 'gi');
  return [...xml.matchAll(pattern)].map((match) => attributes(match[0]));
}

/** A path inside the archive, from a link relative to the file holding it. */
function resolve(from: string, href: string): string {
  let path = href.split(/[?#]/)[0] ?? '';
  try {
    path = decodeURIComponent(path);
  } catch {
    // A stray % is just part of the name.
  }
  const parts = path.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const part of path.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function imageType(path: string): string | undefined {
  return IMAGE_TYPES[path.split('.').pop()?.toLowerCase() ?? ''];
}

function firstImageIn(xhtml: string): string | undefined {
  const match =
    /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(xhtml) ??
    /<image\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(xhtml);
  return match?.[1] ?? match?.[2];
}

/** Links that may be the cover, the most trustworthy first: images or pages holding one. */
function candidates(opf: string): string[] {
  const manifest: ManifestItem[] = tags(opf, 'item').map((tag) => ({
    id: tag.id ?? '',
    href: tag.href ?? '',
    type: tag['media-type'] ?? '',
    properties: tag.properties ?? '',
  }));
  const byId = (id: string | undefined) => manifest.find((item) => item.id === id);
  const links: (string | undefined)[] = [];

  links.push(manifest.find((item) => /\bcover-image\b/.test(item.properties))?.href);
  const named = tags(opf, 'meta').find((tag) => tag.name?.toLowerCase() === 'cover')?.content;
  links.push(byId(named)?.href ?? named);
  links.push(tags(opf, 'reference').find((tag) => tag.type?.toLowerCase() === 'cover')?.href);
  links.push(
    manifest.find((item) => item.type.startsWith('image/') && /cover/i.test(item.id + item.href))
      ?.href,
  );
  links.push(byId(tags(opf, 'itemref')[0]?.idref)?.href);
  return links.filter((link): link is string => !!link);
}

/** The cover image of an EPUB, or null if it has none or isn't readable. */
export function epubCover(file: Uint8Array): ExtractedImage | null {
  const read = (wanted: (name: string) => boolean) =>
    unzipSync(file, {
      filter: (entry) => wanted(entry.name) && entry.originalSize <= MAX_IMAGE,
    });
  try {
    const container = read((name) => name.toLowerCase() === 'meta-inf/container.xml');
    const containerXml = Object.values(container)[0];
    if (!containerXml) return null;
    const opfPath = tags(strFromU8(containerXml), 'rootfile')[0]?.['full-path'];
    if (!opfPath) return null;
    const opfData = read((name) => name === opfPath)[opfPath];
    if (!opfData) return null;

    for (const link of candidates(strFromU8(opfData))) {
      const path = resolve(opfPath, link);
      if (imageType(path)) {
        const data = read((name) => name === path)[path];
        const type = imageType(path);
        if (data && type) return { data, type };
        continue;
      }
      const page = read((name) => name === path)[path];
      const inside = page && firstImageIn(strFromU8(page));
      if (!inside) continue;
      const imagePath = resolve(path, inside);
      const data = read((name) => name === imagePath)[imagePath];
      const type = imageType(imagePath);
      if (data && type) return { data, type };
    }
    return null;
  } catch {
    return null;
  }
}
