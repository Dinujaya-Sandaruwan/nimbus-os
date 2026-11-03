/**
 * The package document: a book's metadata, its files and its reading order,
 * plus the check for encryption that decides whether it can be read at all.
 */
import { BookError } from '../errors';

import { attrLocal, byLocal, collapseSpace, parseXml } from './markup';
import { resolveHref } from './paths';
import type { EpubZip } from './zip';

export interface ManifestItem {
  id: string;
  path: string;
  mediaType: string;
  properties: string[];
}

export interface SpineRef {
  item: ManifestItem;
  linear: boolean;
}

export interface PackageInfo {
  opfPath: string;
  title: string;
  authors: string[];
  language: string;
  identifier: string;
  manifest: ManifestItem[];
  spine: SpineRef[];
  navPath: string | null;
  ncxPath: string | null;
  fixedLayout: boolean;
  rtl: boolean;
}

/** Font obfuscation (which is not DRM), by the file it applies to. */
export type ObfuscatedFonts = Map<string, 'idpf' | 'adobe'>;

const IDPF_FONT = 'http://www.idpf.org/2008/embedding';
const ADOBE_FONT = 'http://ns.adobe.com/pdf/enc#RC';

async function findOpf(zip: EpubZip): Promise<string> {
  if (zip.has('META-INF/container.xml')) {
    const container = parseXml(await zip.readText('META-INF/container.xml'));
    const rootfiles = byLocal(container, 'rootfile');
    const best =
      rootfiles.find((r) => attrLocal(r, 'media-type')?.includes('oebps-package')) ?? rootfiles[0];
    const fullPath = best ? attrLocal(best, 'full-path') : null;
    if (fullPath) {
      const resolved = resolveHref('', fullPath).path;
      if (zip.has(resolved)) return resolved;
    }
  }
  const fallback = zip.names().find((name) => name.toLowerCase().endsWith('.opf'));
  if (fallback) return fallback;
  throw new BookError('damaged', "The file doesn't look like an EPUB: it has no package document.");
}

/** Whether this is real encryption of the book's text; font obfuscation is fine. */
export async function readEncryption(zip: EpubZip): Promise<ObfuscatedFonts> {
  const fonts: ObfuscatedFonts = new Map();
  if (!zip.has('META-INF/encryption.xml')) return fonts;
  const xml = parseXml(await zip.readText('META-INF/encryption.xml'));
  for (const data of byLocal(xml, 'EncryptedData')) {
    const method = byLocal(data, 'EncryptionMethod')[0];
    const algorithm = method ? attrLocal(method, 'Algorithm') : null;
    const reference = byLocal(data, 'CipherReference')[0];
    const uri = reference ? attrLocal(reference, 'URI') : null;
    if (!uri) continue;
    const path = resolveHref('', uri).path;
    if (algorithm === IDPF_FONT) fonts.set(path, 'idpf');
    else if (algorithm === ADOBE_FONT) fonts.set(path, 'adobe');
    else if (!/\.(ttf|otf|woff2?|eot)$/i.test(path)) {
      throw new BookError(
        'drm',
        'Its pages are encrypted with digital rights management, so only the app it was bought for can open it.',
      );
    }
  }
  return fonts;
}

function authorsOf(metadata: Element): string[] {
  const creators = byLocal(metadata, 'creator');
  const isAuthor = (el: Element) => {
    const role = attrLocal(el, 'role');
    return !role || role === 'aut';
  };
  const authors = creators.filter(isAuthor).map((el) => collapseSpace(el.textContent));
  const names = authors.length > 0 ? authors : creators.map((el) => collapseSpace(el.textContent));
  return [...new Set(names.filter(Boolean))];
}

/** Reads the package document. Throws a BookError when the book has no reading order. */
export async function readPackage(zip: EpubZip): Promise<PackageInfo> {
  const opfPath = await findOpf(zip);
  const opf = parseXml(await zip.readText(opfPath));
  const metadata = byLocal(opf, 'metadata')[0] ?? opf.documentElement;
  const metas = byLocal(metadata, 'meta');
  const metaProperty = (name: string) =>
    metas.find((m) => attrLocal(m, 'property') === name)?.textContent.trim() ?? null;
  const metaNamed = (name: string) =>
    metas.find((m) => attrLocal(m, 'name') === name)?.getAttribute('content') ?? null;

  const manifest: ManifestItem[] = byLocal(opf, 'item').flatMap((el) => {
    const id = attrLocal(el, 'id');
    const href = attrLocal(el, 'href');
    if (!id || !href) return [];
    return [
      {
        id,
        path: resolveHref(opfPath, href).path,
        mediaType: (attrLocal(el, 'media-type') ?? '').toLowerCase(),
        properties: (attrLocal(el, 'properties') ?? '').split(/\s+/).filter(Boolean),
      },
    ];
  });
  const byId = new Map(manifest.map((item) => [item.id, item]));

  const spineEl = byLocal(opf, 'spine')[0];
  let spine: SpineRef[] = (spineEl ? byLocal(spineEl, 'itemref') : []).flatMap((el) => {
    const item = byId.get(attrLocal(el, 'idref') ?? '');
    if (!item || !zip.has(item.path)) return [];
    return [{ item, linear: attrLocal(el, 'linear') !== 'no' }];
  });
  if (spine.length === 0) {
    // No usable reading order: fall back to every page in the manifest.
    spine = manifest
      .filter((item) => /x?html/.test(item.mediaType) && zip.has(item.path))
      .filter((item) => !item.properties.includes('nav'))
      .map((item) => ({ item, linear: true }));
  }
  if (spine.length === 0) {
    throw new BookError('empty', 'The book lists no pages to read.');
  }

  const identifierId = attrLocal(opf.documentElement, 'unique-identifier');
  const identifiers = byLocal(metadata, 'identifier');
  const identifier =
    identifiers.find((el) => attrLocal(el, 'id') === identifierId) ?? identifiers[0];

  const ncxId = spineEl ? attrLocal(spineEl, 'toc') : null;
  const ncx =
    (ncxId ? byId.get(ncxId) : undefined) ??
    manifest.find((item) => item.mediaType === 'application/x-dtbncx+xml');
  const nav = manifest.find((item) => item.properties.includes('nav'));

  return {
    opfPath,
    title: collapseSpace(byLocal(metadata, 'title')[0]?.textContent),
    authors: authorsOf(metadata),
    language: collapseSpace(byLocal(metadata, 'language')[0]?.textContent),
    identifier: collapseSpace(identifier?.textContent),
    manifest,
    spine,
    navPath: nav?.path ?? null,
    ncxPath: ncx?.path ?? null,
    fixedLayout:
      metaProperty('rendition:layout') === 'pre-paginated' || metaNamed('fixed-layout') === 'true',
    rtl: spineEl ? attrLocal(spineEl, 'page-progression-direction') === 'rtl' : false,
  };
}
