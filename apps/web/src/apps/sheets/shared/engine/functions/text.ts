import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Scalar } from '../calcValues';
import { MAX_TEXT_LENGTH, toText } from '../coerce';

import { scalarArg, valuesInOrder } from './args';
import { registerFunctions } from './registry';

/** Text functions. */

const VALUE = cellError('#VALUE!');

registerFunctions([
  {
    name: 'CONCAT',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let result = '';
      const append = (value: Scalar): CellError | undefined => {
        const text = toText(value);
        if (isCellError(text)) return text;
        result += text;
        return result.length > MAX_TEXT_LENGTH ? VALUE : undefined;
      };
      for (const arg of args) {
        let values: Scalar[];
        if (arg instanceof RefValue) values = valuesInOrder(arg, ctx);
        else if (arg instanceof ArrayValue) values = arg.data;
        else values = [scalarArg(arg)];
        for (const value of values) {
          const error = append(value);
          if (error) return error;
        }
      }
      return result;
    },
  },
  {
    name: 'LEN',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([value]) => {
      const text = toText(scalarArg(value));
      return isCellError(text) ? text : text.length;
    },
  },
]);
