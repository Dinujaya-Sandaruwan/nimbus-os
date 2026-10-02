/**
 * An Office file is a zip package of parts (XML mostly) linked by
 * relationships. These are the views of it that readers and writers of a
 * part get.
 */

/** A relationship from one part to another, its target resolved to a path in the package. */
export interface Rel {
  id: string;
  /** The relationship type's URI. */
  type: string;
  /** The target's path from the package root (no leading slash), or the URL when external. */
  target: string;
  external: boolean;
}

/** The package being read. Part names match whatever their case, as zip names in Office do. */
export interface PackageReader {
  /** A part's XML, or null when it's missing or not well-formed. */
  xml(path: string): Document | null;
  bytes(path: string): Uint8Array | undefined;
  /** The relationships of the part at `path`, by id. */
  rels(path: string): Map<string, Rel>;
  /** Every part's path. */
  paths(): string[];
}

/** The package being written. */
export interface PackageWriter {
  /** Adds a part at `path` (no leading slash) of the given content type. */
  addPart(path: string, contentType: string, data: string | Uint8Array): void;
  /** Declares the content type of every part with an extension, as `png`. */
  addDefault(extension: string, contentType: string): void;
  /** The first path `prefix` + n + `suffix` no part has yet, n from 1, as `xl/drawings/drawing1.xml`. */
  freePath(prefix: string, suffix: string): string;
  /** Adds a relationship from part `from` and returns its id. `target` is a path from the root, or a URL when external. */
  addRel(from: string, type: string, target: string, external?: boolean): string;
}
