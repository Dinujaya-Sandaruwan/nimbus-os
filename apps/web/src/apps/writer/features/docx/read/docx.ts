import type { Node as PMNode } from 'prosemirror-model';

import { DOC_ATTRS, schema } from '../../../shared/model/schema';
import type { DocSettings, NumRef } from '../../../shared/model/types';
import { LINE_COLOR, readColor } from '../color';
import { REL } from '../write/context';
import { kid } from '../xml';
import { unzip } from '../zip';

import { readBlocks, readBody, sectionOf } from './body';
import { readRels, readXml, type ReadContext, type Rel } from './context';
import { readNumbering } from './numbering';
import { readProperties } from './package';
import { readSection, readSettings } from './settings';
import { readComments, readHeaders, readNotes } from './stories';
import { readLang, readStyles } from './styles';
import { readTheme } from './theme';

/**
 * A Word file (`.docx`) as a document: the package's root relationships
 * lead to the body, whose relationships lead to everything else. Parts
 * the body needs to refer to (lists, notes, comments) are read first, the
 * headers and footers last, with the section that names them.
 */

export class DocxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocxError';
  }
}

export function readDocx(bytes: Uint8Array): PMNode {
  let files: Record<string, Uint8Array>;
  try {
    files = unzip(bytes);
  } catch {
    throw new DocxError('The file isn’t a Word document.');
  }
  const root = readRels(files, '');
  const target = (from: Map<string, Rel>, type: string) =>
    [...from.values()].find((rel) => rel.type === type && !rel.external)?.target;
  const main = target(root, REL.document);
  const document = main ? readXml(files, main) : null;
  const body = kid(document?.documentElement, 'w:body');
  if (!main || !body) throw new DocxError('The Word document has no body that Writer can read.');

  const rels = readRels(files, main);
  const part = (type: string, from = rels) => {
    const path = target(from, type);
    return path ? readXml(files, path) : null;
  };

  const styleLists = new Map<string, NumRef>();
  const stylesXml = part(REL.styles);
  const styles = readStyles(stylesXml, styleLists);
  const numbering = readNumbering(part(REL.numbering));
  const theme = readTheme(part(REL.theme));
  const comments = readComments(files, rels);

  const context: ReadContext = {
    files,
    part: main,
    rels,
    media: new Map(),
    notes: readNotes(files, rels),
    comments: comments.ids,
    styleLists,
    lists: new Set(Object.keys(numbering.nums)),
    state: { comments: new Set(), fields: [] },
    inToc: false,
    blocks: readBlocks,
  };
  const content = readBody(body, context);

  const base = DOC_ATTRS.settings as DocSettings;
  const lang = readLang(stylesXml) ?? base.lang;
  const { settings, mirrorMargins, evenAndOdd } = readSettings(part(REL.settings), {
    ...base,
    lang,
  });
  const { page, refs } = readSection(sectionOf(body), lang);
  if (mirrorMargins) page.mirrorMargins = true;
  page.evenAndOdd = evenAndOdd;

  const background = readColor(kid(document?.documentElement, 'w:background'), LINE_COLOR);
  const doc = schema.nodes.doc.create(
    {
      page,
      styles,
      numbering,
      theme,
      headers: readHeaders(refs.headers, context),
      footers: readHeaders(refs.footers, context),
      comments: comments.threads,
      properties: readProperties(part(REL.core, root), part(REL.app, root)),
      settings,
      background: background && background !== 'auto' ? background : null,
    },
    content,
  );
  doc.check();
  return doc;
}
