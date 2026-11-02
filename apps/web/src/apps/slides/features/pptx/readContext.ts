/** What reading one part needs to know, and the package it reads from. */
import { strFromU8, unzipSync } from 'fflate';

import { newId } from '../../shared/model/ids';
import type { ClrMap, Media } from '../../shared/model/types';

import { attr, deep, kids, parseXml } from './xml';

export interface Rel {
  type: string;
  target: string;
  external: boolean;
}

export const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
};

const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

export function resolveTarget(from: string, target: string): string {
  const raw = target.startsWith('/') ? target.slice(1) : folderOf(from) + target;
  const out: string[] = [];
  let decoded = raw;
  try {
    decoded = decodeURI(raw);
  } catch {
    // Keep it as written.
  }
  for (const segment of decoded.split('/')) {
    if (segment === '..') out.pop();
    else if (segment !== '.' && segment !== '') out.push(segment);
  }
  return out.join('/');
}

/** The unzipped file, each part parsed once it's asked for. */
export class Source {
  readonly media: Record<string, Media> = {};
  readonly warnings = new Set<string>();
  private readonly mediaByPath = new Map<string, string>();
  private readonly files: Record<string, Uint8Array>;

  constructor(bytes: Uint8Array) {
    try {
      this.files = unzipSync(bytes);
    } catch {
      throw new Error('This isn’t a PowerPoint file, or it’s password protected.');
    }
  }

  bytes(path: string): Uint8Array | undefined {
    return this.files[path];
  }

  text(path: string): string | undefined {
    const data = this.files[path];
    return data && strFromU8(data);
  }

  xml(path: string): Element | null {
    const text = this.text(path);
    return text === undefined ? null : parseXml(text);
  }

  rels(path: string): Map<string, Rel> {
    const slash = path.lastIndexOf('/');
    const relsPath = path
      ? `${path.slice(0, slash + 1)}_rels/${path.slice(slash + 1)}.rels`
      : '_rels/.rels';
    const out = new Map<string, Rel>();
    for (const rel of kids(this.xml(relsPath), 'Relationship')) {
      const id = attr(rel, 'Id');
      const target = attr(rel, 'Target');
      if (!id || !target) continue;
      const external = attr(rel, 'TargetMode') === 'External';
      out.set(id, {
        type: attr(rel, 'Type') ?? '',
        target: external ? target : resolveTarget(path, target),
        external,
      });
    }
    return out;
  }

  /** The id of the picture at `path` in the deck, adding it the first time. */
  mediaId(path: string): string | null {
    const known = this.mediaByPath.get(path);
    if (known) return known;
    const data = this.files[path];
    if (!data) return null;
    const ext = /\.([^./]+)$/.exec(path)?.[1]?.toLowerCase() ?? 'png';
    if (ext === 'emf' || ext === 'wmf')
      this.warnings.add(
        'EMF and WMF pictures can’t be shown here, though they’re kept in the file.',
      );
    const id = newId('m');
    this.media[id] = { id, ext, mime: MIME_BY_EXT[ext] ?? 'application/octet-stream', bytes: data };
    this.mediaByPath.set(path, id);
    return id;
  }
}

/** A theme's numbered formats, which `<p:style>` and `<p:bgRef>` refer to. */
export interface ThemeFormats {
  fills: Element[];
  lines: Element[];
  backgrounds: Element[];
}

export function themeFormats(themeRoot: Element | null): ThemeFormats {
  const list = (name: string) => kids(deep(themeRoot, name)[0]);
  return {
    fills: list('fillStyleLst'),
    lines: list('lnStyleLst'),
    backgrounds: list('bgFillStyleLst'),
  };
}

/** One part being read. */
export interface PartReader {
  source: Source;
  rels: Map<string, Rel>;
  clrMap: ClrMap;
  formats: ThemeFormats;
  /** A file's shape numbers, against the ids they become, for animations. */
  shapeIds: Map<string, string>;
}
