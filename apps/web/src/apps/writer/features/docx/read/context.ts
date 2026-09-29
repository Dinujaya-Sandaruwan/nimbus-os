import type { Mark, Node as PMNode } from 'prosemirror-model';

import type { NumRef } from '../../../shared/model/types';
import { attr, findAll, parseXml } from '../xml';
import { text } from '../zip';

/**
 * What reading a package's parts shares: its files, the relationships of
 * the part being read (a picture in a header is found from the header's),
 * the pictures already turned into data URLs, and what the body refers
 * to elsewhere: notes, comments and the lists styles carry.
 */

export interface Rel {
  type: string;
  /** A path in the package, or a URL for an external target. */
  target: string;
  external: boolean;
}

/** A complex field being read, from its `begin` to its `end`. */
export interface OpenField {
  instr: string;
  /** Reading its instruction, or its result. */
  phase: 'instr' | 'result';
  /**
   * What its result becomes: a field node (`capture`), text wearing a
   * link (`link`), or the document's own content (`pass`), as a table of
   * contents' entries are.
   */
  mode: 'capture' | 'link' | 'pass';
  result: string;
  /** The formatting of its first run, which the field node wears. */
  marks: readonly Mark[] | null;
  /** A hyperlink field's link. */
  link: Mark | null;
}

export interface ReadContext {
  files: Record<string, Uint8Array>;
  /** The part being read, e.g. `word/document.xml`. */
  part: string;
  rels: Map<string, Rel>;
  /** Package paths already read as data URLs. */
  media: Map<string, string>;
  /** The notes parts, and their notes by Word's id. */
  notes: Record<'foot' | 'end', { part: string; byId: Map<string, Element> }>;
  /** Word's comment ids to the thread each belongs to. */
  comments: Map<string, string>;
  /** Lists that paragraph styles carry, as Word numbers headings. */
  styleLists: Map<string, NumRef>;
  /** Word's list ids that have a definition. */
  lists: Set<string>;
  /** Across paragraphs: the comments open, by Word's id, and the complex fields. */
  state: { comments: Set<string>; fields: OpenField[] };
  /** Inside a table of contents, where page references are plain text. */
  inToc: boolean;
  /** Reads blocks, so cells, text boxes and notes can hold paragraphs and tables. */
  blocks: (elements: Element[], context: ReadContext) => PMNode[];
}

/** A part as XML, or null when it's missing or isn't well formed. */
export function readXml(files: Record<string, Uint8Array>, path: string): Document | null {
  const source = text(files[path]);
  if (source === null) return null;
  const doc = parseXml(source);
  return doc.getElementsByTagName('parsererror').length ? null : doc;
}

/** Where a part's relationships are kept: `word/_rels/document.xml.rels` for `word/document.xml`. */
export function relsPath(path: string): string {
  const slash = path.lastIndexOf('/');
  return `${path.slice(0, slash + 1)}_rels/${path.slice(slash + 1)}.rels`;
}

/** A relationship's target as a path from the package root, from the part it's relative to. */
export function resolveTarget(part: string, target: string): string {
  const segments = target.startsWith('/') ? [] : part.split('/').slice(0, -1);
  for (const segment of target.replace(/^\//, '').split('/')) {
    if (segment === '..') segments.pop();
    else if (segment !== '.' && segment !== '') segments.push(segment);
  }
  return segments.join('/');
}

export function readRels(files: Record<string, Uint8Array>, part: string): Map<string, Rel> {
  const rels = new Map<string, Rel>();
  const doc = readXml(files, relsPath(part));
  for (const node of findAll(doc, 'rel:Relationship')) {
    const id = attr(node, 'Id');
    const target = attr(node, 'Target');
    if (!id || target === null) continue;
    const external = attr(node, 'TargetMode') === 'External';
    rels.set(id, {
      type: attr(node, 'Type') ?? '',
      target: external ? target : resolveTarget(part, target),
      external,
    });
  }
  return rels;
}

/** The context for another part: the same package, that part's relationships. */
export const forPart = (context: ReadContext, part: string): ReadContext => ({
  ...context,
  part,
  rels: readRels(context.files, part),
  state: { comments: new Set(), fields: [] },
  inToc: false,
});

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
};

function base64(bytes: Uint8Array): string {
  let binary = '';
  // In slices, as spreading a whole picture would overflow the call stack.
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** A related picture as a source an image can show: its bytes as a data URL, or its web address. */
export function pictureSource(context: ReadContext, id: string | null): string | null {
  const rel = id ? context.rels.get(id) : undefined;
  if (!rel) return null;
  if (rel.external) return /^https?:/i.test(rel.target) ? rel.target : null;
  const known = context.media.get(rel.target);
  if (known) return known;
  const bytes = context.files[rel.target];
  if (!bytes) return null;
  const extension = rel.target.slice(rel.target.lastIndexOf('.') + 1).toLowerCase();
  const src = `data:${MIME[extension] ?? 'application/octet-stream'};base64,${base64(bytes)}`;
  context.media.set(rel.target, src);
  return src;
}
