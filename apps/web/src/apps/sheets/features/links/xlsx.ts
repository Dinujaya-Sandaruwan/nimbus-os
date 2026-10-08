import type { Hyperlink } from '../../shared/model/hyperlink';
import { parseSqref, sqrefRange } from '../../shared/model/rangeList';
import type { XlsxExtension } from '../../shared/ooxml/extension';
import { attr, el, kids, relAttr } from '../../shared/ooxml/xml';

export const REL_HYPERLINK =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';

/** A file path as the external target Excel expects, and back. */
const FILE = 'file://';
const toTarget = (address: string) =>
  address.startsWith('/') ? FILE + encodeURI(address) : address;
const fromTarget = (target: string) =>
  target.startsWith(`${FILE}/`) ? decodeURI(target.slice(FILE.length)) : target;

/**
 * Links in Excel files: the worksheet's `<hyperlinks>`, each a `ref`
 * with a place in the workbook (`location`) or an `r:id` to an external
 * relationship holding the address, as Excel writes them.
 */
export const linksXlsx: XlsxExtension = {
  name: 'links',
  worksheet: {
    hyperlinks: {
      read: ([node], ctx) => {
        const links: Hyperlink[] = [];
        for (const link of kids(node, 'hyperlink')) {
          const range = parseSqref(attr(link, 'ref'))[0];
          const rel = ctx.rels.get(relAttr(link) ?? '');
          const address = rel?.external ? fromTarget(rel.target) : undefined;
          const location = attr(link, 'location') ?? undefined;
          const tooltip = attr(link, 'tooltip') ?? undefined;
          if (!range || !(address ?? location)) continue;
          links.push({
            range,
            ...(address && { address }),
            ...(location && { location }),
            ...(tooltip && { tooltip }),
          });
        }
        if (links.length) ctx.sheet.hyperlinks = links;
      },
      write: (ctx) => {
        const links = ctx.sheet.hyperlinks;
        if (!links?.length) return undefined;
        return el(
          'hyperlinks',
          {},
          ...links.map((link) =>
            el('hyperlink', {
              ref: sqrefRange(link.range),
              'r:id': link.address
                ? ctx.addRel(REL_HYPERLINK, toTarget(link.address), true)
                : undefined,
              location: link.location,
              tooltip: link.tooltip,
            }),
          ),
        );
      },
    },
  },
};
