import { cellError } from '../../model/values';
import { LambdaValue, type Lazy } from '../calcValues';

import { registerFunctions } from './registry';

/**
 * LAMBDA and the functions that call LAMBDAs.
 *
 * LAMBDA(x, y, body) gives a LambdaValue (see calcValues.ts): the body
 * unevaluated, its parameter names and the LET names in force. It is
 * called by the evaluator when `(...)` follows it (`=LAMBDA(x,x+1)(2)`) or
 * its name (a LET variable, a parameter, or a defined name such as
 * `=TOCELSIUS(A1)`), and by functions here through `ctx.callLambda`.
 */

const VALUE = cellError('#VALUE!');

/** Excel's limit on a LAMBDA's parameters. */
const MAX_PARAMS = 253;

/**
 * A parameter name: Excel's rules for names, except that periods aren't
 * allowed and the single letters R and C are (`LAMBDA(r,c,r*c)`). The
 * lexer has already told names from references and logicals.
 */
const PARAM = /^[A-Za-z_\\¡-￿][\w\\?¡-￿]{0,254}$/;

registerFunctions([
  {
    name: 'LAMBDA',
    minArgs: 1,
    maxArgs: MAX_PARAMS + 1,
    args: ['lazy'],
    call: (args, ctx) => {
      const nodes = (args as Lazy[]).map((arg) => arg.node);
      const body = nodes[nodes.length - 1];
      if (!body || body.type === 'missing') return VALUE;
      const params: string[] = [];
      for (const node of nodes.slice(0, -1)) {
        if (node.type !== 'name' || node.sheet !== undefined || !PARAM.test(node.name))
          return VALUE;
        const param = node.name.toUpperCase();
        if (params.includes(param)) return VALUE;
        params.push(param);
      }
      return new LambdaValue(params, body, ctx.names);
    },
  },
  {
    name: 'ISOMITTED',
    minArgs: 1,
    maxArgs: 1,
    args: ['lazy'],
    call: ([arg], ctx) => {
      const node = (arg as Lazy).node;
      return node.type === 'name' && ctx.omitted?.has(node.name.toUpperCase()) === true;
    },
  },
]);
