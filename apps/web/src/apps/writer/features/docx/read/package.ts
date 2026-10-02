import type { DocProperties } from '../../../shared/model/types';
import { find } from '../xml';

/** The document's properties, as File › Info shows them, from `docProps/core.xml` and `app.xml`. */

export function readProperties(core: Document | null, app: Document | null): DocProperties {
  const properties: DocProperties = {};
  const text = (doc: Document | null, name: string) => {
    const value = find(doc, name)?.textContent.trim();
    return value === undefined || value === '' ? undefined : value;
  };
  const fields = {
    title: text(core, 'dc:title'),
    subject: text(core, 'dc:subject'),
    creator: text(core, 'dc:creator'),
    keywords: text(core, 'cp:keywords'),
    description: text(core, 'dc:description'),
    lastModifiedBy: text(core, 'cp:lastModifiedBy'),
    created: text(core, 'dcterms:created'),
    modified: text(core, 'dcterms:modified'),
    category: text(core, 'cp:category'),
    company: text(app, 'ep:Company'),
  };
  for (const [key, value] of Object.entries(fields))
    if (value !== undefined) properties[key as keyof typeof fields] = value;
  const revision = Number(text(core, 'cp:revision'));
  if (Number.isInteger(revision) && revision > 0) properties.revision = revision;
  return properties;
}
