import type { Node } from '../../../shared/engine/ast';
import { parseFormula } from '../../../shared/engine/parser';
import { printFormula } from '../../../shared/engine/printer';
import { tableNodeToFile } from '../../../shared/engine/structured';
import { el, NS, part } from '../../../shared/ooxml/xml';

/**
 * Functions newer than the file format (Excel 2010 onwards). A file names
 * them with `_xlfn.`, so older Excels show `#NAME?` rather than misreading
 * them; without it, Excel itself reads them as unknown names.
 */
const FUTURE_FUNCTIONS = new Set(
  `ACOT ACOTH AGGREGATE ANCHORARRAY ARABIC ARRAYTOTEXT BASE BETA.DIST BETA.INV BINOM.DIST
  BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR BITRSHIFT BITXOR BYCOL BYROW CEILING.MATH
  CEILING.PRECISE CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST CHOOSECOLS
  CHOOSEROWS COMBINA CONCAT CONFIDENCE.NORM CONFIDENCE.T COT COTH COVARIANCE.P COVARIANCE.S CSC
  CSCH DAYS DECIMAL DROP ECMA.CEILING ERF.PRECISE ERFC.PRECISE EXPAND EXPON.DIST F.DIST
  F.DIST.RT F.INV F.INV.RT F.TEST FILTERXML FLOOR.MATH FLOOR.PRECISE FORECAST.ETS
  FORECAST.ETS.CONFINT FORECAST.ETS.SEASONALITY FORECAST.ETS.STAT FORECAST.LINEAR FORMULATEXT
  GAMMA GAMMA.DIST GAMMA.INV GAMMALN.PRECISE GAUSS GROUPBY HSTACK HYPGEOM.DIST IFNA IFS IMAGE
  IMCOSH IMCOT IMCSC IMCSCH IMSEC IMSECH IMSINH IMTAN ISFORMULA ISOMITTED ISOWEEKNUM LAMBDA LET
  LOGNORM.DIST LOGNORM.INV MAKEARRAY MAP MAXIFS MINIFS MODE.MULT MODE.SNGL MUNIT NEGBINOM.DIST
  NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV NUMBERVALUE PDURATION PERCENTILE.EXC PERCENTILE.INC
  PERCENTOF PERCENTRANK.EXC PERCENTRANK.INC PERMUTATIONA PHI PIVOTBY POISSON.DIST QUARTILE.EXC
  QUARTILE.INC QUERYSTRING RANDARRAY RANK.AVG RANK.EQ REDUCE REGEXEXTRACT REGEXREPLACE REGEXTEST
  RRI SCAN SEC SECH SEQUENCE SHEET SHEETS SINGLE SKEW.P SORTBY STDEV.P STDEV.S STOCKHISTORY
  SWITCH T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T T.TEST TAKE TEXTAFTER TEXTBEFORE TEXTJOIN
  TEXTSPLIT TOCOL TOROW TRIMRANGE UNICHAR UNICODE UNIQUE VALUETOTEXT VAR.P VAR.S VSTACK
  WEBSERVICE WEIBULL.DIST WRAPCOLS WRAPROWS XLOOKUP XMATCH XOR Z.TEST`.split(/\s+/),
);

/** Functions Excel names with a second prefix, `_xlfn._xlws.`. */
const WORKSHEET_FUNCTIONS = new Set(['FILTER', 'SORT']);

/**
 * Functions whose result is an array whatever their arguments are, so a
 * cell calling one is a dynamic array formula even when it fits one cell.
 */
const ARRAY_FUNCTIONS = new Set(
  `CHOOSECOLS CHOOSEROWS DROP EXPAND FILTER GROUPBY HSTACK MAKEARRAY MAP PIVOTBY RANDARRAY SCAN
  SEQUENCE SORT SORTBY TAKE TEXTSPLIT TOCOL TOROW TRIMRANGE UNIQUE VSTACK WRAPCOLS WRAPROWS
  BYROW BYCOL`.split(/\s+/),
);

/** A formula as a file stores it. */
export interface FileFormula {
  /** The text, without `=`. */
  text: string;
  /** Whether the parser could read it; one it can't is written as it is. */
  ok: boolean;
  /** Whether it is a dynamic array formula: it spills, or reads a spill. */
  dynamic: boolean;
}

const call = (name: string, args: Node[]): Node => ({ type: 'call', name, args });

const unparen = (node: Node): Node => (node.type === 'paren' ? unparen(node.inner) : node);

function prefixed(name: string): string {
  if (WORKSHEET_FUNCTIONS.has(name)) return `_xlfn._xlws.${name}`;
  return FUTURE_FUNCTIONS.has(name) ? `_xlfn.${name}` : name;
}

/** What converting a formula found, and the table it is in. */
interface Found {
  dynamic: boolean;
  table: string | undefined;
}

/**
 * The tree as a file spells it. `params` are the LET and LAMBDA names in
 * scope, upper case: a file prefixes them with `_xlpm.`.
 */
function toFile(node: Node, params: ReadonlySet<string>, found: Found): Node {
  const convert = (child: Node, scope = params) => toFile(child, scope, found);
  switch (node.type) {
    case 'call': {
      if (ARRAY_FUNCTIONS.has(node.name)) found.dynamic = true;
      const scope = new Set(params);
      const last = node.args.length - 1;
      const param = (arg: Node): Node => {
        if (arg.type !== 'name' || arg.sheet !== undefined) return convert(arg, scope);
        scope.add(arg.name.toUpperCase());
        return { ...arg, name: `_xlpm.${arg.name}` };
      };
      let args: Node[];
      if (node.name === 'LET')
        // Each name is in scope from the value after it on.
        args = node.args.map((arg, i) =>
          i < last && i % 2 === 0 ? param(arg) : convert(arg, scope),
        );
      else if (node.name === 'LAMBDA') {
        const named = node.args.slice(0, last).map(param);
        args = [...named, ...node.args.slice(last).map((arg) => convert(arg, scope))];
      } else args = node.args.map((arg) => convert(arg));
      return call(prefixed(node.name), args);
    }
    case 'name':
      return node.sheet === undefined && params.has(node.name.toUpperCase())
        ? { ...node, name: `_xlpm.${node.name}` }
        : node;
    case 'unary':
      if (node.op === '@') return call('_xlfn.SINGLE', [convert(unparen(node.operand))]);
      return { ...node, operand: convert(node.operand) };
    case 'percent':
      return { ...node, operand: convert(node.operand) };
    case 'binary':
      return { ...node, left: convert(node.left), right: convert(node.right) };
    case 'paren':
      return { ...node, inner: convert(node.inner) };
    case 'spill':
      found.dynamic = true;
      return call('_xlfn.ANCHORARRAY', [node.ref]);
    case 'table':
      return tableNodeToFile(node, found.table);
    default:
      return node;
  }
}

/**
 * A formula as the model keeps it, as a file stores it: newer functions
 * get their `_xlfn.` prefixes, `@x` becomes `_xlfn.SINGLE(x)`, `A1#`
 * becomes `_xlfn.ANCHORARRAY(A1)`, and LET and LAMBDA's names `_xlpm.`.
 * Structured references name their table (`table`, the one holding the
 * formula, for those that don't) and spell `[@Col]` as
 * `[[#This Row],[Col]]`. The reverse of `formulaFromFile`.
 */
export function formulaToFile(formula: string, table?: string): FileFormula {
  const source = formula.startsWith('=') ? formula.slice(1) : formula;
  const parsed = parseFormula(source);
  if (!parsed.ok) return { text: source, ok: false, dynamic: false };
  const found: Found = { dynamic: false, table };
  const text = printFormula(toFile(parsed.ast, new Set(), found));
  return { text, ok: true, dynamic: found.dynamic };
}

const XDA = 'http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray';

/**
 * xl/metadata.xml as Excel writes it for dynamic arrays: one cell metadata
 * record (XLDAPR) that `cm="1"` on a cell points to, marking its array
 * formula as one that spills rather than a Ctrl+Shift+Enter one.
 */
export function metadataPart(): string {
  return part(
    el(
      'metadata',
      { xmlns: NS.main, 'xmlns:xda': XDA },
      el(
        'metadataTypes',
        { count: 1 },
        el('metadataType', {
          name: 'XLDAPR',
          minSupportedVersion: 120000,
          copy: 1,
          pasteAll: 1,
          pasteValues: 1,
          merge: 1,
          splitFirst: 1,
          rowColShift: 1,
          clearFormats: 1,
          clearComments: 1,
          assign: 1,
          coerce: 1,
          cellMeta: 1,
        }),
      ),
      el(
        'futureMetadata',
        { name: 'XLDAPR', count: 1 },
        el(
          'bk',
          {},
          el(
            'extLst',
            {},
            el(
              'ext',
              { uri: '{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}' },
              el('xda:dynamicArrayProperties', { fDynamic: 1, fCollapsed: 0 }),
            ),
          ),
        ),
      ),
      el('cellMetadata', { count: 1 }, el('bk', {}, el('rc', { t: 1, v: 0 }))),
    ),
  );
}
