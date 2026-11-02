import type { WorkbookProperties } from '../../../shared/model/workbook';
import { el, part, text } from '../../../shared/ooxml/xml';

const value = (name: string, content: string | undefined, attrs = {}) =>
  content ? el(name, attrs, text(content)) : null;

/** An ISO time as core properties want it: to the second, in UTC. */
export const w3cdtf = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** docProps/core.xml: File > Info's title, author and dates. */
export function corePart(properties: WorkbookProperties, now: Date): string {
  const date = { 'xsi:type': 'dcterms:W3CDTF' };
  return part(
    el(
      'cp:coreProperties',
      {
        'xmlns:cp': 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties',
        'xmlns:dc': 'http://purl.org/dc/elements/1.1/',
        'xmlns:dcterms': 'http://purl.org/dc/terms/',
        'xmlns:dcmitype': 'http://purl.org/dc/dcmitype/',
        'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
      },
      value('dc:title', properties.title),
      value('dc:subject', properties.subject),
      value('dc:creator', properties.creator),
      value('cp:keywords', properties.keywords),
      value('dc:description', properties.description),
      value('cp:lastModifiedBy', properties.lastModifiedBy),
      value('dcterms:created', properties.created ?? w3cdtf(now), date),
      value('dcterms:modified', w3cdtf(now), date),
      value('cp:category', properties.category),
    ),
  );
}

/** docProps/app.xml: the application and the company. */
export function appPart(properties: WorkbookProperties): string {
  return part(
    el(
      'Properties',
      {
        xmlns: 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties',
        'xmlns:vt': 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes',
      },
      el('Application', {}, 'Microsoft Excel'),
      el('DocSecurity', {}, '0'),
      el('ScaleCrop', {}, 'false'),
      value('Company', properties.company),
      el('LinksUpToDate', {}, 'false'),
      el('SharedDoc', {}, 'false'),
      el('HyperlinksChanged', {}, 'false'),
      el('AppVersion', {}, '16.0300'),
    ),
  );
}
