import type { DocAttrs } from '../../../shared/model/document';
import type { HeaderKind } from '../../../shared/model/types';
import { el, part, val, xmlns } from '../xml';

import { border, twips } from './properties';

/**
 * The section's page (`w:sectPr`, last in the body) and the document's
 * settings (`settings.xml`), which between them hold what Layout and
 * Design set.
 */

export interface HeaderRefs {
  headers: Partial<Record<HeaderKind, string>>;
  footers: Partial<Record<HeaderKind, string>>;
}

const LINE_RESTART = { page: 'newPage', continuous: 'continuous' } as const;

export function sectionProperties(attrs: DocAttrs, refs: HeaderRefs): string {
  const { page } = attrs;
  const { margins, columns } = page;
  const references = (name: string, ids: Partial<Record<HeaderKind, string>>) =>
    (['default', 'first', 'even'] as const).map(
      (kind) => ids[kind] && el(name, { 'w:type': kind, 'r:id': ids[kind] }),
    );
  const borders = page.borders;
  return el(
    'w:sectPr',
    {},
    references('w:headerReference', refs.headers),
    references('w:footerReference', refs.footers),
    el('w:pgSz', {
      'w:w': twips(page.width),
      'w:h': twips(page.height),
      'w:orient': page.orientation === 'landscape' ? 'landscape' : undefined,
    }),
    el('w:pgMar', {
      'w:top': twips(margins.top),
      'w:right': twips(margins.right),
      'w:bottom': twips(margins.bottom),
      'w:left': twips(margins.left),
      'w:header': twips(margins.header),
      'w:footer': twips(margins.footer),
      'w:gutter': twips(margins.gutter),
    }),
    borders &&
      el(
        'w:pgBorders',
        {},
        (['top', 'left', 'bottom', 'right'] as const).map((side) =>
          border(`w:${side}`, borders[side], attrs.theme),
        ),
      ),
    page.lineNumbers &&
      el('w:lnNumType', {
        'w:countBy': page.lineNumbers.countBy,
        'w:restart': LINE_RESTART[page.lineNumbers.restart],
      }),
    (page.pageNumbers.format !== 'decimal' || page.pageNumbers.start !== undefined) &&
      el('w:pgNumType', {
        'w:fmt': page.pageNumbers.format === 'decimal' ? undefined : page.pageNumbers.format,
        'w:start': page.pageNumbers.start,
      }),
    el('w:cols', {
      'w:num': columns.count > 1 ? columns.count : undefined,
      'w:space': twips(columns.space),
      'w:sep': columns.separator ? 1 : undefined,
    }),
    page.vAlign !== 'top' && val('w:vAlign', page.vAlign),
    page.titlePage && el('w:titlePg'),
  );
}

export function settingsPart(attrs: DocAttrs): string {
  const { settings, page } = attrs;
  return part(
    el(
      'w:settings',
      { ...xmlns('w', 'r', 'm', 'mc', 'w14', 'w15'), 'mc:Ignorable': 'w14 w15' },
      el('w:zoom', { 'w:percent': 100 }),
      attrs.background && el('w:displayBackgroundShape'),
      page.mirrorMargins && el('w:mirrorMargins'),
      settings.trackChanges && el('w:trackRevisions'),
      settings.readOnly && el('w:documentProtection', { 'w:edit': 'readOnly', 'w:enforcement': 1 }),
      val('w:defaultTabStop', twips(settings.defaultTab)),
      settings.hyphenation && el('w:autoHyphenation'),
      page.evenAndOdd && el('w:evenAndOddHeaders'),
      val('w:characterSpacingControl', 'doNotCompress'),
      el('w:footnotePr', {}, el('w:footnote', { 'w:id': -1 }), el('w:footnote', { 'w:id': 0 })),
      el('w:endnotePr', {}, el('w:endnote', { 'w:id': -1 }), el('w:endnote', { 'w:id': 0 })),
      el(
        'w:compat',
        {},
        el('w:compatSetting', {
          'w:name': 'compatibilityMode',
          'w:uri': 'http://schemas.microsoft.com/office/word',
          'w:val': 15,
        }),
      ),
      el('w:themeFontLang', { 'w:val': settings.lang }),
      el('w:clrSchemeMapping', {
        'w:bg1': 'light1',
        'w:t1': 'dark1',
        'w:bg2': 'light2',
        'w:t2': 'dark2',
        'w:accent1': 'accent1',
        'w:accent2': 'accent2',
        'w:accent3': 'accent3',
        'w:accent4': 'accent4',
        'w:accent5': 'accent5',
        'w:accent6': 'accent6',
        'w:hyperlink': 'hyperlink',
        'w:followedHyperlink': 'followedHyperlink',
      }),
      val('w:decimalSymbol', '.'),
      val('w:listSeparator', ','),
    ),
  );
}
