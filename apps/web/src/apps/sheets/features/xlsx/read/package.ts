import { strFromU8, unzipSync } from 'fflate';

import type { PackageReader, Rel } from '../../../shared/ooxml/package';
import { attr, kids, parseXml } from '../../../shared/ooxml/xml';

/** Why a file couldn't be opened, in words for the user. */
export class XlsxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XlsxError';
  }
}

/** The folder a part is in, with its trailing slash; '' at the root. */
const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** `target` as seen from the part at `from`, as a path from the root. */
export function resolveTarget(from: string, target: string): string {
  const raw = target.startsWith('/') ? target.slice(1) : folderOf(from) + target;
  const out: string[] = [];
  for (const segment of decoded(raw).split('/')) {
    if (segment === '..') out.pop();
    else if (segment !== '.' && segment !== '') out.push(segment);
  }
  return out.join('/');
}

/** The relationships part of the part at `path` ('' for the package's own). */
export const relsPath = (path: string): string =>
  `${folderOf(path)}_rels/${path.slice(folderOf(path).length)}.rels`;

/**
 * The package in `bytes`. Parts are found whatever the case of their names
 * (zip names in Office files are case-insensitive), and parsed once.
 */
export function openPackage(bytes: Uint8Array): PackageReader {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new XlsxError('The file isn’t an Excel workbook, or it is damaged.');
  }
  const byName = new Map<string, string>();
  for (const name of Object.keys(files)) byName.set(name.toLowerCase(), name);
  const docs = new Map<string, Document | null>();
  const relCache = new Map<string, Map<string, Rel>>();

  const bytesOf = (path: string): Uint8Array | undefined => {
    const name = byName.get(path.toLowerCase());
    return name === undefined ? undefined : files[name];
  };

  const xml = (path: string): Document | null => {
    const key = path.toLowerCase();
    if (docs.has(key)) return docs.get(key) ?? null;
    const data = bytesOf(path);
    let doc: Document | null = null;
    if (data) {
      try {
        doc = parseXml(strFromU8(data));
      } catch {
        doc = null;
      }
    }
    docs.set(key, doc);
    return doc;
  };

  const rels = (path: string): Map<string, Rel> => {
    const key = path.toLowerCase();
    const cached = relCache.get(key);
    if (cached) return cached;
    const map = new Map<string, Rel>();
    for (const node of kids(xml(relsPath(path))?.documentElement, 'Relationship')) {
      const id = attr(node, 'Id');
      const type = attr(node, 'Type');
      const target = attr(node, 'Target');
      if (id === null || type === null || target === null) continue;
      const external = attr(node, 'TargetMode') === 'External';
      map.set(id, { id, type, target: external ? target : resolveTarget(path, target), external });
    }
    relCache.set(key, map);
    return map;
  };

  return { xml, bytes: bytesOf, rels, paths: () => Object.keys(files) };
}

/** The first internal relationship whose type is accepted by `match`. */
export function relOfType(
  rels: Map<string, Rel>,
  match: (type: string) => boolean,
): Rel | undefined {
  for (const rel of rels.values()) if (!rel.external && match(rel.type)) return rel;
  return undefined;
}
