import { cellError } from '../model/values';

import type { ArrayItem, BinaryOp, Node, RefNode } from './ast';
import { tokenize, type Token } from './lexer';

/**
 * Reads a formula into a syntax tree with Excel's grammar and precedence,
 * tightest first:
 *
 *   :  (range)   space (intersection)   , (union, inside parentheses)
 *   -  +  @  (prefix)       %       ^       * /       + -       &
 *   =  <>  <  >  <=  >=
 *
 * As in Excel, negation binds tighter than `^`, so `-2^2` is 4, and `^` is
 * left-associative, so `2^3^2` is 64.
 */

/** Why a formula can't be read, and where: what the UI's "There's a problem with this formula" points at. */
export interface FormulaSyntaxError {
  message: string;
  /** Offsets into the text as given (a leading `=` counts). */
  start: number;
  end: number;
}

export type ParseResult = { ok: true; ast: Node } | { ok: false; error: FormulaSyntaxError };

/** Excel's limit on a formula's length. */
export const MAX_FORMULA_LENGTH = 8192;

const PRECEDENCE: Partial<Record<string, number>> = {
  '=': 1,
  '<>': 1,
  '<': 1,
  '>': 1,
  '<=': 1,
  '>=': 1,
  '&': 2,
  '+': 3,
  '-': 3,
  '*': 4,
  '/': 4,
  '^': 5,
};

class SyntaxFail extends Error {
  constructor(readonly error: FormulaSyntaxError) {
    super(error.message);
  }
}

class Parser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly length: number,
  ) {}

  private fail(message: string, token?: Token): never {
    const start = token?.start ?? this.length;
    throw new SyntaxFail({ message, start, end: token?.end ?? start });
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private skipWs(): void {
    while (this.tokens[this.pos]?.kind === 'ws') this.pos++;
  }

  /** The next token if it has `kind` (and `op`), consuming it. */
  private take(kind: Token['kind'], op?: string): Token | undefined {
    const token = this.peek();
    if (token?.kind !== kind || (op !== undefined && !(token.kind === 'op' && token.op === op)))
      return undefined;
    this.pos++;
    return token;
  }

  parseFormula(): Node {
    const bad = this.tokens.find((token) => token.kind === 'bad');
    if (bad?.kind === 'bad') this.fail(bad.message, bad);
    this.skipWs();
    if (!this.peek()) this.fail('The formula is empty');
    const node = this.parseExpression();
    this.skipWs();
    const extra = this.peek();
    if (extra)
      this.fail(extra.kind === ')' ? 'Unmatched closing parenthesis' : 'Unexpected text', extra);
    return node;
  }

  private parseExpression(minPrec = 1): Node {
    let left = this.parsePrefix();
    for (;;) {
      const save = this.pos;
      this.skipWs();
      const token = this.peek();
      const prec = token?.kind === 'op' ? PRECEDENCE[token.op] : undefined;
      if (token?.kind !== 'op' || prec === undefined || prec < minPrec) {
        this.pos = save;
        return left;
      }
      this.pos++;
      const right = this.parseExpression(prec + 1);
      left = { type: 'binary', op: token.op as BinaryOp, left, right };
    }
  }

  private parsePrefix(): Node {
    this.skipWs();
    const token = this.peek();
    if (token?.kind === 'op' && (token.op === '-' || token.op === '+' || token.op === '@')) {
      this.pos++;
      return { type: 'unary', op: token.op, operand: this.parsePrefix() };
    }
    let node = this.parseIntersection();
    for (;;) {
      const save = this.pos;
      this.skipWs();
      if (!this.take('op', '%')) {
        this.pos = save;
        return node;
      }
      node = { type: 'percent', operand: node };
    }
  }

  // Space between two references is the intersection operator; space
  // before an operator, comma or bracket is only space.
  private parseIntersection(): Node {
    let left = this.parseRange();
    for (;;) {
      if (this.peek()?.kind !== 'ws') return left;
      const save = this.pos;
      this.skipWs();
      const next = this.peek();
      if (
        !next ||
        !(['ref', 'name', 'func', '(', 'table'] as Token['kind'][]).includes(next.kind)
      ) {
        this.pos = save;
        return left;
      }
      left = { type: 'binary', op: ' ', left, right: this.parseRange() };
    }
  }

  private parseRange(): Node {
    let left = this.parsePrimary();
    while (this.take('op', ':'))
      left = { type: 'binary', op: ':', left, right: this.parsePrimary() };
    return left;
  }

  private parsePrimary(): Node {
    this.skipWs();
    const token = this.peek();
    if (!token) this.fail('The formula ends too soon');
    this.pos++;
    switch (token.kind) {
      case 'number':
        if (!Number.isFinite(token.value)) this.fail('The number is too large', token);
        return { type: 'number', value: token.value };
      case 'string':
        if (token.value.length > 255)
          this.fail('Text in a formula is limited to 255 characters', token);
        return { type: 'string', value: token.value };
      case 'bool':
        return { type: 'bool', value: token.value };
      case 'error':
        return { type: 'error', code: token.code };
      case 'ref': {
        if (!token.ref) return { type: 'error', code: '#REF!' };
        const ref: RefNode = { type: 'ref', ref: token.ref };
        if (token.sheet !== undefined) ref.sheet = token.sheet;
        if (token.sheetEnd !== undefined) ref.sheetEnd = token.sheetEnd;
        return this.take('#') ? { type: 'spill', ref } : ref;
      }
      case 'name':
        return token.sheet === undefined
          ? { type: 'name', name: token.name }
          : { type: 'name', name: token.name, sheet: token.sheet };
      case 'table':
        return { type: 'table', table: token.table, spec: token.spec };
      case 'func':
        return this.invocations({ type: 'call', name: token.name, args: this.parseArgs(token) });
      case '(': {
        let inner = this.parseExpression();
        this.skipWs();
        while (this.take(','))
          inner = { type: 'binary', op: ',', left: inner, right: this.parseExpression() };
        this.skipWs();
        if (!this.take(')')) this.fail('A parenthesis is missing', this.peek());
        return this.invocations({ type: 'paren', inner });
      }
      case '{':
        return this.parseArray(token);
      default:
        return this.fail(
          token.kind === ')' ? 'Something is missing before the parenthesis' : 'Unexpected text',
          token,
        );
    }
  }

  /**
   * Argument lists straight after a call or parentheses, each calling the
   * LAMBDA before it: `LAMBDA(x,x+1)(2)`, `LAMBDA(x,LAMBDA(y,x+y))(1)(2)`.
   */
  private invocations(callee: Node): Node {
    let node = callee;
    for (let open = this.peek(); open?.kind === '('; open = this.peek()) {
      this.pos++;
      node = { type: 'invoke', callee: node, args: this.parseArgs(open) };
    }
    return node;
  }

  private parseArgs(open: Token): Node[] {
    const args: Node[] = [];
    this.skipWs();
    if (this.take(')')) return args;
    for (;;) {
      this.skipWs();
      const next = this.peek();
      args.push(
        next?.kind === ',' || next?.kind === ')' ? { type: 'missing' } : this.parseExpression(),
      );
      this.skipWs();
      if (this.take(')')) break;
      if (!this.take(',')) this.fail('A parenthesis is missing', this.peek() ?? open);
    }
    if (args.length > 255) this.fail('A function takes at most 255 arguments', open);
    return args;
  }

  private parseArray(open: Token): Node {
    const rows: ArrayItem[][] = [[]];
    for (;;) {
      this.skipWs();
      rows[rows.length - 1]?.push(this.parseArrayItem());
      this.skipWs();
      if (this.take('}')) break;
      if (this.take(';')) rows.push([]);
      else if (!this.take(','))
        this.fail('An array constant is missing its closing brace', this.peek() ?? open);
    }
    const width = rows[0]?.length ?? 0;
    if (rows.some((row) => row.length !== width))
      this.fail('Every row of an array constant must be the same length', open);
    return { type: 'array', rows };
  }

  private parseArrayItem(): ArrayItem {
    let token = this.peek();
    let sign = 1;
    if (token?.kind === 'op' && (token.op === '-' || token.op === '+')) {
      if (token.op === '-') sign = -1;
      this.pos++;
      token = this.peek();
      if (token?.kind !== 'number')
        this.fail('An array constant may only hold numbers, text, logicals and errors', token);
    }
    this.pos++;
    switch (token?.kind) {
      case 'number':
        return sign * token.value;
      case 'string':
        return token.value;
      case 'bool':
        return token.value;
      case 'error':
        return cellError(token.code);
      default:
        return this.fail(
          'An array constant may only hold numbers, text, logicals and errors',
          token,
        );
    }
  }
}

/**
 * Reads a formula, with or without its leading `=`, into a syntax tree, or
 * says where it goes wrong. Function names aren't checked here: an unknown
 * one calculates as #NAME?, as in Excel.
 */
export function parseFormula(formula: string): ParseResult {
  if (formula.length > MAX_FORMULA_LENGTH)
    return {
      ok: false,
      error: { message: 'A formula is limited to 8192 characters', start: 0, end: formula.length },
    };
  try {
    return { ok: true, ast: new Parser(tokenize(formula), formula.length).parseFormula() };
  } catch (e) {
    if (e instanceof SyntaxFail) return { ok: false, error: e.error };
    throw e;
  }
}
