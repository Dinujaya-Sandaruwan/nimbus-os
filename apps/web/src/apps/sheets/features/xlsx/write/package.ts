import { strToU8, zipSync } from 'fflate';

import type { PackageWriter } from '../../../shared/ooxml/package';
import { el, NS, part } from '../../../shared/ooxml/xml';
import { CONTENT_TYPES } from '../parts';
import { relsPath } from '../read/package';

interface PendingRel {
  id: string;
  type: string;
  target: string;
  external: boolean;
}

/** `target` (a path from the root) as a relationship from the part at `from` writes it. */
export function relativeTarget(from: string, target: string): string {
  const fromDirs = from.split('/').slice(0, -1);
  const to = target.split('/');
  let common = 0;
  while (common < fromDirs.length && common < to.length - 1 && fromDirs[common] === to[common])
    common++;
  return [...fromDirs.slice(common).map(() => '..'), ...to.slice(common)].join('/');
}

/**
 * The package being written: its parts with their content types and each
 * part's relationships. `[Content_Types].xml` and the `_rels` parts are
 * made from them when it's zipped.
 */
export class XlsxPackage implements PackageWriter {
  private readonly parts = new Map<string, { type: string; data: string | Uint8Array }>();
  private readonly defaults = new Map<string, string>([
    ['rels', CONTENT_TYPES.rels],
    ['xml', 'application/xml'],
  ]);
  private readonly rels = new Map<string, PendingRel[]>();

  addPart(path: string, contentType: string, data: string | Uint8Array): void {
    this.parts.set(path, { type: contentType, data });
  }

  addDefault(extension: string, contentType: string): void {
    this.defaults.set(extension.toLowerCase(), contentType);
  }

  has(path: string): boolean {
    return this.parts.has(path);
  }

  freePath(prefix: string, suffix: string): string {
    for (let n = 1; ; n++) {
      const path = `${prefix}${String(n)}${suffix}`;
      if (!this.parts.has(path)) return path;
    }
  }

  addRel(from: string, type: string, target: string, external = false): string {
    const list = this.rels.get(from) ?? [];
    this.rels.set(from, list);
    const id = `rId${String(list.length + 1)}`;
    list.push({ id, type, target, external });
    return id;
  }

  /** The finished file. */
  zip(): Uint8Array {
    const files: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8(this.contentTypes()),
    };
    for (const [from, list] of this.rels)
      files[from === '' ? '_rels/.rels' : relsPath(from)] = strToU8(relsPart(from, list));
    for (const [path, { data }] of this.parts)
      files[path] = typeof data === 'string' ? strToU8(data) : data;
    return zipSync(files, { level: 6 });
  }

  private contentTypes(): string {
    const overrides = [...this.parts].filter(([path, { type }]) => {
      const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
      return this.defaults.get(ext) !== type;
    });
    return part(
      el(
        'Types',
        { xmlns: NS.ct },
        [...this.defaults].map(([ext, type]) =>
          el('Default', { Extension: ext, ContentType: type }),
        ),
        overrides.map(([path, { type }]) =>
          el('Override', { PartName: `/${path}`, ContentType: type }),
        ),
      ),
    );
  }
}

function relsPart(from: string, list: PendingRel[]): string {
  return part(
    el(
      'Relationships',
      { xmlns: NS.rel },
      list.map((rel) =>
        el('Relationship', {
          Id: rel.id,
          Type: rel.type,
          Target: rel.external ? rel.target : relativeTarget(from, rel.target),
          TargetMode: rel.external ? 'External' : undefined,
        }),
      ),
    ),
  );
}
