import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/**
 * Builds and opens packages in tests: hand-written parts as Excel,
 * LibreOffice or Google Sheets would write them.
 */

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Zips parts given as text, by path. */
export function zipParts(parts: Record<string, string>): Uint8Array {
  return zipSync(
    Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)])),
  );
}

/** A package's parts as text, by path. */
export function unzipParts(bytes: Uint8Array): Record<string, string> {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes)).map(([path, data]) => [path, strFromU8(data)]),
  );
}

export const worksheet = (body: string, extra = '') =>
  `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${MAIN}" xmlns:r="${R}"${extra}>${body}</worksheet>`;

/**
 * A minimal workbook as Excel lays it out: `sheets` maps names to the
 * worksheet XML, `before` and `after` go around workbook.xml's `<sheets>`, and
 * `parts` adds or replaces parts (styles, shared strings, theme).
 */
export interface PackageOptions {
  parts?: Record<string, string>;
  before?: string;
  after?: string;
  /** Attributes added to a sheet's `<sheet>`, by name. */
  sheetAttrs?: Record<string, string>;
}

export function excelPackage(
  sheets: Record<string, string>,
  options: PackageOptions = {},
): Uint8Array {
  const { parts = {}, before = '', after = '', sheetAttrs = {} } = options;
  const names = Object.keys(sheets);
  const rels = names.map(
    (_, i) =>
      `<Relationship Id="rId${String(i + 1)}" Type="${R}/worksheet" Target="worksheets/sheet${String(i + 1)}.xml"/>`,
  );
  const extra = ['styles', 'sharedStrings', 'theme']
    .filter((name) => Object.keys(parts).some((path) => path.includes(name)))
    .map((name, i) => {
      const target = name === 'theme' ? 'theme/theme1.xml' : `${name}.xml`;
      return `<Relationship Id="rId${String(names.length + i + 1)}" Type="${R}/${name}" Target="${target}"/>`;
    });
  const all: Record<string, string> = {
    '[Content_Types].xml': `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}${extra.join('')}</Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0"?><workbook xmlns="${MAIN}" xmlns:r="${R}">${before}<sheets>${names
      .map(
        (name, i) =>
          `<sheet name="${name}" sheetId="${String(i + 1)}" r:id="rId${String(i + 1)}"${sheetAttrs[name] ?? ''}/>`,
      )
      .join('')}</sheets>${after}</workbook>`,
  };
  names.forEach((name, i) => {
    all[`xl/worksheets/sheet${String(i + 1)}.xml`] = sheets[name] ?? '';
  });
  return zipParts({ ...all, ...parts });
}
