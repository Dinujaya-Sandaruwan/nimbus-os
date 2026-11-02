import type { Node as PMNode } from 'prosemirror-model';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

/** A text file's characters, whichever encoding it's in: UTF-16 by its mark, UTF-8, or Windows'. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** A document of paragraphs on a new blank document's page and styles, never without one. */
export function documentOf(
  content: readonly PMNode[],
  attrs: Record<string, unknown> = {},
): PMNode {
  const base = createDocument();
  const body = content.length ? content : [schema.nodes.paragraph.create()];
  return schema.nodes.doc.create({ ...base.attrs, ...attrs }, body);
}

/** Plain text as a document: a paragraph a line, tabs as tabs, as Word opens a .txt. */
export function textToDocument(text: string): PMNode {
  const paragraphs = text
    .replace(/\n$/, '')
    .split(/\r\n?|\n/)
    .map((line) =>
      schema.nodes.paragraph.create(
        { style: 'NoSpacing' },
        line
          .split('\t')
          .flatMap((part, index) => [
            ...(index ? [schema.nodes.tab.create()] : []),
            ...(part ? [schema.text(part)] : []),
          ]),
      ),
    );
  return documentOf(paragraphs);
}

export const readText = (bytes: Uint8Array): Promise<PMNode> =>
  Promise.resolve(textToDocument(decodeText(bytes)));
