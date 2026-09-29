import type { Fragment, Node as PMNode } from 'prosemirror-model';

import type { DocAttrs } from '../../../shared/model/document';
import { el, part, xmlns } from '../xml';

/**
 * What writing a document's parts shares: its attributes, the pictures
 * and notes gathered on the way, and ids that must be unique across the
 * whole package. Each part has its own relationships, as a picture in a
 * header is related from the header's part, not the document's.
 */

export const REL = {
  document: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  core: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
  app: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties',
  styles: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles',
  numbering: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering',
  settings: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings',
  theme: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme',
  header: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header',
  footer: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer',
  footnotes: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes',
  endnotes: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes',
  comments: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments',
  commentsExtended: 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended',
  image: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
  hyperlink: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink',
} as const;

export class Rels {
  private readonly list: { id: string; type: string; target: string; external: boolean }[] = [];

  add(type: string, target: string, external = false): string {
    const found = this.list.find(
      (rel) => rel.type === type && rel.target === target && rel.external === external,
    );
    if (found) return found.id;
    const id = `rId${String(this.list.length + 1)}`;
    this.list.push({ id, type, target, external });
    return id;
  }

  get size(): number {
    return this.list.length;
  }

  xml(): string {
    return part(
      el(
        'Relationships',
        { xmlns: 'http://schemas.openxmlformats.org/package/2006/relationships' },
        this.list.map((rel) =>
          el('Relationship', {
            Id: rel.id,
            Type: rel.type,
            Target: rel.target,
            TargetMode: rel.external ? 'External' : undefined,
          }),
        ),
      ),
    );
  }
}

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/tiff': 'tiff',
};

export interface MediaFile {
  /** Path inside the package, under `word/`. */
  name: string;
  mime: string;
  bytes: Uint8Array;
}

function decodeDataUrl(src: string): { mime: string; bytes: Uint8Array } | null {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(src);
  if (!match?.[1] || match[3] === undefined) return null;
  const data = match[3];
  if (!match[2])
    return { mime: match[1], bytes: new TextEncoder().encode(decodeURIComponent(data)) };
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime: match[1], bytes };
}

/** The pictures in the package, each once however many times it's shown. */
export class Media {
  private readonly bySrc = new Map<string, MediaFile | null>();

  /** The picture's file, or null when its source can't be packaged (not a data URL). */
  add(src: string): MediaFile | null {
    const known = this.bySrc.get(src);
    if (known !== undefined) return known;
    const decoded = decodeDataUrl(src);
    const extension = decoded && EXTENSIONS[decoded.mime];
    const file =
      decoded && extension
        ? {
            name: `media/image${String(this.files.length + 1)}.${extension}`,
            mime: decoded.mime,
            bytes: decoded.bytes,
          }
        : null;
    this.bySrc.set(src, file);
    return file;
  }

  get files(): MediaFile[] {
    return [...this.bySrc.values()].filter((file): file is MediaFile => !!file);
  }
}

export interface NoteXml {
  id: number;
  /** The note's paragraphs, the reference mark already at the start of the first. */
  body: string;
}

/** A comment as `comments.xml` holds it; a reply names the one it answers. */
export interface CommentXml {
  id: number;
  author: string;
  initials: string;
  date: string;
  text: string[];
  /** The `w14:paraId` of its last paragraph, which replies and resolving refer to. */
  paraId: string;
  parent?: string;
  done: boolean;
}

export interface WriteContext {
  attrs: DocAttrs;
  media: Media;
  /** The relationships of the part being written. */
  rels: Rels;
  notes: { foot: NoteXml[]; end: NoteXml[] };
  /** Word's comment ids for each thread, the thread's first, then its replies'. */
  comments: Map<string, number[]>;
  /** Word's list ids for Writer's, which may be any string. */
  numIds: Map<string, number>;
  /** Unique ids for bookmarks, drawings and tracked changes. */
  next: { bookmark: number; drawing: number; change: number };
  /** The relationships of the notes parts, which notes' pictures and links go in. */
  noteRels: { foot: Rels; end: Rels };
  /** Comments open and left to write, in the body; null in parts comments can't be in. */
  commentState: CommentState | null;
  /** Writes blocks, so tables, text boxes and notes can hold paragraphs and tables. */
  blocks: (content: Fragment, context: WriteContext) => string;
  /** Writes a paragraph, with markup to lead its runs, as a note's reference mark does. */
  paragraph: (node: PMNode, context: WriteContext, lead?: string) => string;
}

/** Comments still open, and how many marked pieces of text each has left, across paragraphs. */
export interface CommentState {
  left: Map<string, number>;
  open: Set<string>;
}

/** The context for another part: the same package, its own relationships. */
export const forPart = (context: WriteContext, rels: Rels): WriteContext => ({
  ...context,
  rels,
  commentState: null,
});

/** The namespaces a story part (the document, a header, the notes) declares. */
export const STORY_NS = {
  ...xmlns('w', 'r', 'wp', 'a', 'pic', 'wps', 'm', 'mc', 'w14', 'w15', 'v', 'o'),
  'mc:Ignorable': 'w14 w15',
};
