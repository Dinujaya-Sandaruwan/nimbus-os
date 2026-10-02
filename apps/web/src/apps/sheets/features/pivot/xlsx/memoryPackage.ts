import type { PackageReader, PackageWriter, Rel } from '../../../shared/ooxml/package';
import { parseXml } from '../../../shared/ooxml/xml';

/** A package held in memory, for testing extensions without zipping: one view to write, one to read. */
export function memoryPackage(): {
  writer: PackageWriter;
  reader: PackageReader;
  parts: Map<string, { type: string; data: string }>;
} {
  const parts = new Map<string, { type: string; data: string }>();
  const rels = new Map<string, Rel[]>();
  const writer: PackageWriter = {
    addPart: (path, type, data) => {
      parts.set(path, {
        type,
        data: typeof data === 'string' ? data : new TextDecoder().decode(data),
      });
    },
    addDefault: () => undefined,
    freePath: (prefix, suffix) => {
      let n = 1;
      while (parts.has(`${prefix}${String(n)}${suffix}`)) n++;
      return `${prefix}${String(n)}${suffix}`;
    },
    addRel: (from, type, target, external = false) => {
      const list = rels.get(from) ?? [];
      const id = `rId${String(list.length + 1)}`;
      list.push({ id, type, target, external });
      rels.set(from, list);
      return id;
    },
  };
  const reader: PackageReader = {
    xml: (path) => {
      const part = parts.get(path);
      return part ? parseXml(part.data) : null;
    },
    bytes: (path) => {
      const part = parts.get(path);
      return part ? new TextEncoder().encode(part.data) : undefined;
    },
    rels: (path) => new Map((rels.get(path) ?? []).map((rel) => [rel.id, rel])),
    paths: () => [...parts.keys()],
  };
  return { writer, reader, parts };
}
