import type { Node as PMNode } from 'prosemirror-model';

import { defaultPageSetup } from './page';
import { schema } from './schema';
import type {
  CommentThread,
  DocProperties,
  DocSettings,
  HeaderSet,
  Numbering,
  PageSetup,
  Styles,
  Theme,
  Watermark,
} from './types';

/** The doc node's attributes, typed. */
export interface DocAttrs {
  page: PageSetup;
  styles: Styles;
  numbering: Numbering;
  theme: Theme;
  headers: HeaderSet;
  footers: HeaderSet;
  comments: Record<string, CommentThread>;
  properties: DocProperties;
  settings: DocSettings;
  background: string | null;
  watermark: Watermark | null;
}

export function docAttrs(doc: PMNode): DocAttrs {
  return doc.attrs as DocAttrs;
}

export function paragraph(text = '', style = 'Normal'): PMNode {
  return schema.nodes.paragraph.create({ style }, text ? schema.text(text) : null);
}

export interface NewDocument {
  /** Picks Letter or A4 and the spelling language. */
  locale?: string;
  author?: string;
  now?: Date;
}

/** A blank document, as Word's File › New › Blank document gives. */
export function createDocument({ locale, author, now = new Date() }: NewDocument = {}): PMNode {
  const lang = locale ?? (typeof navigator === 'undefined' ? 'en-US' : navigator.language);
  const settings: DocSettings = {
    ...(schema.nodes.doc.spec.attrs?.settings?.default as DocSettings),
    lang,
  };
  const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const properties: DocProperties = { created: stamp, modified: stamp, revision: 1 };
  if (author) {
    properties.creator = author;
    properties.lastModifiedBy = author;
  }
  return schema.nodes.doc.create({ page: defaultPageSetup(lang), settings, properties }, [
    paragraph(),
  ]);
}
