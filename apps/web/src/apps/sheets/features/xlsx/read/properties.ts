import type { WorkbookProperties } from '../../../shared/model/workbook';
import { find, textOf } from '../../../shared/ooxml/xml';

const CORE = [
  'title',
  'subject',
  'creator',
  'keywords',
  'description',
  'lastModifiedBy',
  'created',
  'modified',
  'category',
] as const;

/** File > Info's properties, from docProps/core.xml and the company from docProps/app.xml. */
export function readProperties(core: Document | null, app: Document | null): WorkbookProperties {
  const properties: WorkbookProperties = {};
  for (const key of CORE) {
    const value = textOf(find(core, key)).trim();
    if (value) properties[key] = value;
  }
  const company = textOf(find(app, 'Company')).trim();
  if (company) properties.company = company;
  return properties;
}
