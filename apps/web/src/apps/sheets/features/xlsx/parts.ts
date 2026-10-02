/**
 * The names an Excel package's parts go by: relationship types, content
 * types and where the parts live.
 */

const OFFICE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export const REL = {
  officeDocument: `${OFFICE_REL}/officeDocument`,
  worksheet: `${OFFICE_REL}/worksheet`,
  styles: `${OFFICE_REL}/styles`,
  sharedStrings: `${OFFICE_REL}/sharedStrings`,
  theme: `${OFFICE_REL}/theme`,
  sheetMetadata: `${OFFICE_REL}/sheetMetadata`,
  app: `${OFFICE_REL}/extended-properties`,
  core: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
} as const;

/**
 * Whether a relationship is of `type`, comparing the last segment only, so
 * Strict Open XML's URIs (another host and path for the same names) match.
 */
export function isRel(type: string, wanted: string): boolean {
  return type.slice(type.lastIndexOf('/') + 1) === wanted.slice(wanted.lastIndexOf('/') + 1);
}

const SML = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

export const CONTENT_TYPES = {
  workbook: `${SML}.sheet.main+xml`,
  worksheet: `${SML}.worksheet+xml`,
  styles: `${SML}.styles+xml`,
  sharedStrings: `${SML}.sharedStrings+xml`,
  sheetMetadata: `${SML}.sheetMetadata+xml`,
  theme: 'application/vnd.openxmlformats-officedocument.theme+xml',
  core: 'application/vnd.openxmlformats-package.core-properties+xml',
  app: 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
  rels: 'application/vnd.openxmlformats-package.relationships+xml',
} as const;
