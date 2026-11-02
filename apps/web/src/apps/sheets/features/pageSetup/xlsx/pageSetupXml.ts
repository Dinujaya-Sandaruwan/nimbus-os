import { parseSheetA1 } from '../../../shared/model/address';
import {
  DEFAULT_PAGE_SETUP,
  PAPER_SIZES,
  paperById,
  type HeaderFooter,
  type SheetPageSetup,
} from '../../../shared/model/pageSetup';
import type { Sheet } from '../../../shared/model/sheet';
import type {
  SheetReadContext,
  WorkbookReadContext,
  XlsxExtension,
} from '../../../shared/ooxml/extension';
import { attr, boolAttr, el, find, kid, numAttr, text, textOf } from '../../../shared/ooxml/xml';

/**
 * How a sheet prints, in `.xlsx`: printOptions, pageMargins, pageSetup,
 * headerFooter and the manual breaks, which are all this feature's, and
 * the print area and titles, which Excel keeps as names local to the sheet
 * and the core writes back from the page setup.
 */

const setupOf = (sheet: Sheet): SheetPageSetup => sheet.pageSetup ?? DEFAULT_PAGE_SETUP;

const change = (sheet: Sheet, patch: Partial<SheetPageSetup>) => {
  sheet.pageSetup = { ...setupOf(sheet), ...patch };
};

/** `sheetPr`'s Fit to switch, which the core owns but only this feature reads. */
function fitsToPage(ctx: SheetReadContext): boolean {
  const pr = find(ctx.pkg.xml(ctx.path), 'pageSetUpPr');
  return boolAttr(pr, 'fitToPage', false);
}

/** A header or footer's `&L…&C…&R…` as its three sections. `&&` is a literal ampersand. */
export function parseSections(source: string): HeaderFooter {
  const out: HeaderFooter = { left: '', center: '', right: '' };
  let section: keyof HeaderFooter = 'center';
  let at = 0;
  let start = 0;
  const flush = (end: number) => {
    out[section] += source.slice(start, end);
  };
  while (at < source.length) {
    if (source[at] !== '&') {
      at++;
      continue;
    }
    const next = source[at + 1];
    if (next === 'L' || next === 'C' || next === 'R') {
      flush(at);
      section = next === 'L' ? 'left' : next === 'C' ? 'center' : 'right';
      at += 2;
      start = at;
    } else {
      at += 2;
    }
  }
  flush(source.length);
  return out;
}

export function writeSections({ left, center, right }: HeaderFooter): string {
  return (left && `&L${left}`) + (center && `&C${center}`) + (right && `&R${right}`);
}

const ERRORS = { displayed: 'displayed', blank: 'blank', dash: 'dash', NA: 'na' } as const;

function readSetup(element: Element | undefined, ctx: SheetReadContext) {
  const code = numAttr(element, 'paperSize');
  const paper = PAPER_SIZES.find((each) => each.code === code)?.id;
  const fit = fitsToPage(ctx);
  const errors = attr(element, 'errors') as keyof typeof ERRORS | null;
  const comments = attr(element, 'cellComments');
  const first = boolAttr(element, 'useFirstPageNumber', false)
    ? numAttr(element, 'firstPageNumber')
    : undefined;
  change(ctx.sheet, {
    ...(paper && { paper }),
    orientation: attr(element, 'orientation') === 'landscape' ? 'landscape' : 'portrait',
    scale: numAttr(element, 'scale') ?? 100,
    fitTo: fit
      ? {
          wide: numAttr(element, 'fitToWidth') ?? 1,
          tall: numAttr(element, 'fitToHeight') ?? 1,
        }
      : null,
    firstPageNumber: first ?? null,
    pageOrder: attr(element, 'pageOrder') === 'overThenDown' ? 'overThenDown' : 'downThenOver',
    blackAndWhite: boolAttr(element, 'blackAndWhite', false),
    draft: boolAttr(element, 'draft', false),
    comments: comments === 'atEnd' || comments === 'asDisplayed' ? comments : 'none',
    errors: (errors && ERRORS[errors]) ?? 'displayed',
  });
}

function readHeaderFooter(element: Element, sheet: Sheet) {
  const part = (name: string) => parseSections(textOf(kid(element, name)));
  change(sheet, {
    differentFirst: boolAttr(element, 'differentFirst', false),
    differentOddEven: boolAttr(element, 'differentOddEven', false),
    scaleWithDocument: boolAttr(element, 'scaleWithDoc', true),
    alignWithMargins: boolAttr(element, 'alignWithMargins', true),
    header: part('oddHeader'),
    footer: part('oddFooter'),
    evenHeader: part('evenHeader'),
    evenFooter: part('evenFooter'),
    firstHeader: part('firstHeader'),
    firstFooter: part('firstFooter'),
  });
}

const manualBreaks = (element: Element | undefined): number[] =>
  [...(element?.children ?? [])]
    .filter((brk) => boolAttr(brk, 'man', false))
    .map((brk) => numAttr(brk, 'id') ?? 0)
    .filter((id) => id > 0);

function writeBreaks(name: string, ids: readonly number[] | undefined, max: number) {
  if (!ids?.length) return null;
  return el(
    name,
    { count: ids.length, manualBreakCount: ids.length },
    ids.map((id) => el('brk', { id, max, man: 1 })),
  );
}

function writeSetup(setup: SheetPageSetup) {
  const d = DEFAULT_PAGE_SETUP;
  const custom =
    setup.paper !== d.paper ||
    setup.orientation !== d.orientation ||
    setup.scale !== 100 ||
    setup.fitTo ||
    setup.firstPageNumber !== null ||
    setup.pageOrder !== d.pageOrder ||
    setup.blackAndWhite ||
    setup.draft ||
    setup.comments !== 'none' ||
    setup.errors !== 'displayed';
  if (!custom) return null;
  const errors = setup.errors === 'na' ? 'NA' : setup.errors;
  return el('pageSetup', {
    paperSize: paperById(setup.paper).code,
    scale: setup.scale === 100 ? undefined : setup.scale,
    firstPageNumber: setup.firstPageNumber ?? undefined,
    fitToWidth: setup.fitTo && setup.fitTo.wide !== 1 ? setup.fitTo.wide : undefined,
    fitToHeight: setup.fitTo && setup.fitTo.tall !== 1 ? setup.fitTo.tall : undefined,
    pageOrder: setup.pageOrder === 'overThenDown' ? 'overThenDown' : undefined,
    orientation: setup.orientation,
    blackAndWhite: setup.blackAndWhite ? 1 : undefined,
    draft: setup.draft ? 1 : undefined,
    cellComments: setup.comments === 'none' ? undefined : setup.comments,
    errors: errors === 'displayed' ? undefined : errors,
    useFirstPageNumber: setup.firstPageNumber === null ? undefined : 1,
  });
}

function writeHeaderFooter(setup: SheetPageSetup) {
  const parts: [string, HeaderFooter][] = [
    ['oddHeader', setup.header],
    ['oddFooter', setup.footer],
    ['evenHeader', setup.evenHeader],
    ['evenFooter', setup.evenFooter],
    ['firstHeader', setup.firstHeader],
    ['firstFooter', setup.firstFooter],
  ];
  const kids = parts
    .map(([name, sections]) => [name, writeSections(sections)] as const)
    .filter(([, value]) => value)
    .map(([name, value]) => el(name, {}, text(value)));
  const flags =
    setup.differentFirst ||
    setup.differentOddEven ||
    !setup.scaleWithDocument ||
    !setup.alignWithMargins;
  if (!kids.length && !flags) return null;
  return el(
    'headerFooter',
    {
      differentOddEven: setup.differentOddEven ? 1 : undefined,
      differentFirst: setup.differentFirst ? 1 : undefined,
      scaleWithDoc: setup.scaleWithDocument ? undefined : 0,
      alignWithMargins: setup.alignWithMargins ? undefined : 0,
    },
    kids,
  );
}

/** Excel's print names as the page setup: only a single area can be one. */
function readPrintNames({ workbook }: WorkbookReadContext) {
  workbook.names = workbook.names.filter((name) => {
    const key = name.name.toLowerCase();
    if (name.scope === undefined || (key !== 'print_area' && key !== 'print_titles')) return true;
    const sheet = workbook.sheets.find((each) => each.id === name.scope);
    if (!sheet) return true;
    const refs = name.formula
      .split(/,(?=(?:[^']*'[^']*')*[^']*$)/)
      .map((part) => parseSheetA1(part.trim())?.ref);
    if (refs.some((ref) => !ref)) return true;
    if (key === 'print_area') {
      const [ref] = refs;
      if (refs.length !== 1 || !ref) return true;
      const { top, left, bottom, right } = ref;
      change(sheet, { printArea: { top, left, bottom, right } });
      return false;
    }
    for (const ref of refs) {
      if (ref?.kind === 'rows') change(sheet, { titleRows: { first: ref.top, last: ref.bottom } });
      else if (ref?.kind === 'cols')
        change(sheet, { titleCols: { first: ref.left, last: ref.right } });
      else return true;
    }
    return false;
  });
}

export const pageSetupXlsx: XlsxExtension = {
  name: 'pageSetup',
  worksheet: {
    printOptions: {
      read: ([element], { sheet }) =>
        change(sheet, {
          gridlines: boolAttr(element, 'gridLines', false),
          headings: boolAttr(element, 'headings', false),
          centerHorizontally: boolAttr(element, 'horizontalCentered', false),
          centerVertically: boolAttr(element, 'verticalCentered', false),
        }),
      write: ({ sheet }) => {
        const setup = setupOf(sheet);
        if (
          !setup.gridlines &&
          !setup.headings &&
          !setup.centerHorizontally &&
          !setup.centerVertically
        )
          return null;
        return el('printOptions', {
          horizontalCentered: setup.centerHorizontally ? 1 : undefined,
          verticalCentered: setup.centerVertically ? 1 : undefined,
          headings: setup.headings ? 1 : undefined,
          gridLines: setup.gridlines ? 1 : undefined,
        });
      },
    },
    pageMargins: {
      read: ([element], ctx) => {
        const d = DEFAULT_PAGE_SETUP.margins;
        const fit = fitsToPage(ctx) && !setupOf(ctx.sheet).fitTo;
        change(ctx.sheet, {
          margins: {
            top: numAttr(element, 'top') ?? d.top,
            bottom: numAttr(element, 'bottom') ?? d.bottom,
            left: numAttr(element, 'left') ?? d.left,
            right: numAttr(element, 'right') ?? d.right,
            header: numAttr(element, 'header') ?? d.header,
            footer: numAttr(element, 'footer') ?? d.footer,
          },
          ...(fit && { fitTo: { wide: 1, tall: 1 } }),
        });
      },
      write: ({ sheet }) => {
        if (!sheet.pageSetup) return null;
        return el('pageMargins', { ...setupOf(sheet).margins });
      },
    },
    pageSetup: {
      read: ([element], ctx) => readSetup(element, ctx),
      write: ({ sheet }) => writeSetup(setupOf(sheet)),
    },
    headerFooter: {
      read: ([element], { sheet }) => {
        if (element) readHeaderFooter(element, sheet);
      },
      write: ({ sheet }) => writeHeaderFooter(setupOf(sheet)),
    },
    rowBreaks: {
      read: ([element], { sheet }) => {
        const rows = manualBreaks(element);
        if (rows.length) sheet.pageBreaks = { rows, cols: sheet.pageBreaks?.cols ?? [] };
      },
      write: ({ sheet }) => writeBreaks('rowBreaks', sheet.pageBreaks?.rows, 16383),
    },
    colBreaks: {
      read: ([element], { sheet }) => {
        const cols = manualBreaks(element);
        if (cols.length) sheet.pageBreaks = { rows: sheet.pageBreaks?.rows ?? [], cols };
      },
      write: ({ sheet }) => writeBreaks('colBreaks', sheet.pageBreaks?.cols, 1048575),
    },
  },
  readPackage: readPrintNames,
};
