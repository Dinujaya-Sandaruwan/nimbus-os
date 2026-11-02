import type { DocProperties } from '../../../shared/model/types';
import { el, escapeXml, part, xmlns } from '../xml';

/**
 * The package's own parts: what type each part is, the root
 * relationships, and the document's properties as File › Info shows them.
 */

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

export const CONTENT_TYPES = {
  document: `${WORD}.document.main+xml`,
  styles: `${WORD}.styles+xml`,
  numbering: `${WORD}.numbering+xml`,
  settings: `${WORD}.settings+xml`,
  header: `${WORD}.header+xml`,
  footer: `${WORD}.footer+xml`,
  footnotes: `${WORD}.footnotes+xml`,
  endnotes: `${WORD}.endnotes+xml`,
  comments: `${WORD}.comments+xml`,
  commentsExtended: `${WORD}.commentsExtended+xml`,
  theme: 'application/vnd.openxmlformats-officedocument.theme+xml',
  core: 'application/vnd.openxmlformats-package.core-properties+xml',
  app: 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
} as const;

/** `[Content_Types].xml`, from each part's path (from the root, no slash) and type. */
export function contentTypes(parts: Record<string, string>, media: Record<string, string>): string {
  return part(
    el(
      'Types',
      { xmlns: 'http://schemas.openxmlformats.org/package/2006/content-types' },
      el('Default', {
        Extension: 'rels',
        ContentType: 'application/vnd.openxmlformats-package.relationships+xml',
      }),
      el('Default', { Extension: 'xml', ContentType: 'application/xml' }),
      Object.entries(media).map(([extension, type]) =>
        el('Default', { Extension: extension, ContentType: type }),
      ),
      Object.entries(parts).map(([path, type]) =>
        el('Override', { PartName: `/${path}`, ContentType: type }),
      ),
    ),
  );
}

const text = (name: string, value: string | number | undefined, attrs = {}) =>
  value === undefined || value === '' ? null : el(name, attrs, escapeXml(String(value)));

export function corePart(properties: DocProperties): string {
  const date = { 'xsi:type': 'dcterms:W3CDTF' };
  return part(
    el(
      'cp:coreProperties',
      xmlns('cp', 'dc', 'dcterms', 'xsi'),
      text('dc:title', properties.title),
      text('dc:subject', properties.subject),
      text('dc:creator', properties.creator),
      text('cp:keywords', properties.keywords),
      text('dc:description', properties.description),
      text('cp:lastModifiedBy', properties.lastModifiedBy),
      text('cp:revision', properties.revision),
      text('dcterms:created', properties.created, date),
      text('dcterms:modified', properties.modified, date),
      text('cp:category', properties.category),
    ),
  );
}

export function appPart(properties: DocProperties): string {
  return part(
    el(
      'Properties',
      {
        xmlns: 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties',
        'xmlns:vt': 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes',
      },
      el('Template', {}, 'Normal.dotm'),
      el('Application', {}, 'Nimbus Writer'),
      text('Company', properties.company),
      el('AppVersion', {}, '16.0000'),
    ),
  );
}
