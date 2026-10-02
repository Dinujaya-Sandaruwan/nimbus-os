import type { Node as PMNode } from 'prosemirror-model';

import { docAttrs } from '../../../shared/model/document';
import type { HeaderKind } from '../../../shared/model/types';
import { colorAttrs, LINE_COLOR } from '../color';
import { el, part } from '../xml';
import { zip, type Entries } from '../zip';

import { blocks, paragraph } from './body';
import { Media, REL, Rels, STORY_NS, type WriteContext } from './context';
import { numberingPart, wordNumIds } from './numbering';
import { appPart, contentTypes, CONTENT_TYPES, corePart } from './package';
import { countComments } from './runs';
import { sectionProperties, settingsPart, type HeaderRefs } from './settings';
import { commentParts, headerParts, notesPart } from './stories';
import { stylesPart } from './styles';
import { themePart } from './theme';

/**
 * A document as a Word file (`.docx`): the body and its section, then the
 * parts it refers to, each listed with its type and related from the part
 * that uses it, zipped up.
 */

const relsPath = (path: string) => {
  const slash = path.lastIndexOf('/');
  return `${path.slice(0, slash + 1)}_rels/${path.slice(slash + 1)}.rels`;
};

export function writeDocx(doc: PMNode): Uint8Array {
  const attrs = docAttrs(doc);
  const rels = new Rels();
  const context: WriteContext = {
    attrs,
    media: new Media(),
    rels,
    notes: { foot: [], end: [] },
    comments: new Map(),
    numIds: wordNumIds(attrs.numbering),
    next: { bookmark: 0, drawing: 1, change: 1 },
    noteRels: { foot: new Rels(), end: new Rels() },
    commentState: countComments(doc),
    blocks,
    paragraph,
  };

  const entries: Entries = {};
  const types: Record<string, string> = {};
  const add = (path: string, xml: string, type: string, partRels?: Rels) => {
    entries[`word/${path}`] = xml;
    types[`word/${path}`] = type;
    if (partRels?.size) entries[relsPath(`word/${path}`)] = partRels.xml();
  };

  // Word ends the body with a paragraph, as it keeps one after a last table.
  const last = doc.lastChild?.type.name;
  const body = blocks(doc.content, context) + (last === 'paragraph' ? '' : '<w:p/>');

  const refs: HeaderRefs = { headers: {}, footers: {} };
  const headers = headerParts(attrs.headers, 'hdr', 1, context);
  const footers = headerParts(attrs.footers, 'ftr', 1, context);
  const refer = (
    list: typeof headers,
    target: Partial<Record<HeaderKind, string>>,
    type: 'header' | 'footer',
  ) => {
    for (const { kind, part: story } of list) {
      target[kind] = rels.add(REL[type], story.name);
      add(story.name, story.xml, CONTENT_TYPES[type], story.rels);
    }
  };
  refer(headers, refs.headers, 'header');
  refer(footers, refs.footers, 'footer');

  const background =
    attrs.background && el('w:background', colorAttrs(attrs.background, attrs.theme, LINE_COLOR));
  const document = part(
    el('w:document', STORY_NS, background, el('w:body', {}, body, sectionProperties(attrs, refs))),
  );

  rels.add(REL.styles, 'styles.xml');
  add(
    'styles.xml',
    stylesPart(attrs.styles, attrs.theme, attrs.settings.lang),
    CONTENT_TYPES.styles,
  );
  if (context.numIds.size) {
    rels.add(REL.numbering, 'numbering.xml');
    add(
      'numbering.xml',
      numberingPart(attrs.numbering, context.numIds, attrs.theme),
      CONTENT_TYPES.numbering,
    );
  }
  rels.add(REL.settings, 'settings.xml');
  add('settings.xml', settingsPart(attrs), CONTENT_TYPES.settings);
  rels.add(REL.theme, 'theme/theme1.xml');
  add('theme/theme1.xml', themePart(attrs.theme), CONTENT_TYPES.theme);

  rels.add(REL.footnotes, 'footnotes.xml');
  add(
    'footnotes.xml',
    notesPart('foot', context.notes.foot),
    CONTENT_TYPES.footnotes,
    context.noteRels.foot,
  );
  rels.add(REL.endnotes, 'endnotes.xml');
  add(
    'endnotes.xml',
    notesPart('end', context.notes.end),
    CONTENT_TYPES.endnotes,
    context.noteRels.end,
  );

  const comments = commentParts(context);
  if (comments) {
    rels.add(REL.comments, 'comments.xml');
    add('comments.xml', comments.comments, CONTENT_TYPES.comments);
    rels.add(REL.commentsExtended, 'commentsExtended.xml');
    add('commentsExtended.xml', comments.extended, CONTENT_TYPES.commentsExtended);
  }

  add('document.xml', document, CONTENT_TYPES.document, rels);

  const media: Record<string, string> = {};
  for (const file of context.media.files) {
    entries[`word/${file.name}`] = file.bytes;
    media[file.name.slice(file.name.lastIndexOf('.') + 1)] = file.mime;
  }

  const root = new Rels();
  root.add(REL.document, 'word/document.xml');
  root.add(REL.core, 'docProps/core.xml');
  root.add(REL.app, 'docProps/app.xml');
  entries['docProps/core.xml'] = corePart(attrs.properties);
  entries['docProps/app.xml'] = appPart(attrs.properties);
  types['docProps/core.xml'] = CONTENT_TYPES.core;
  types['docProps/app.xml'] = CONTENT_TYPES.app;
  entries['_rels/.rels'] = root.xml();

  // Word finds the types first, so they lead the zip.
  return zip({ '[Content_Types].xml': contentTypes(types, media), ...entries });
}
