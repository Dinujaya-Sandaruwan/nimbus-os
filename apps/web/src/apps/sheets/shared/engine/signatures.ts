import { argsFor, functionInfo, MORE_ARGS } from './functionInfo';

/**
 * What the formula tips show of a function: its arguments by name, as
 * Excel writes them (`[optional]`, `...` for more), and a line on what
 * it does.
 */

export interface Signature {
  name: string;
  args: readonly string[];
  description?: string;
}

/**
 * How the tips show function `name` while its `typed`th argument (from 0)
 * is being typed, the repeating arguments written out that far; undefined
 * when there's no such function.
 */
export function signatureOf(name: string, typed = 0): Signature | undefined {
  const info = functionInfo(name);
  return info && { name: info.name, args: argsFor(info, typed + 1), description: info.description };
}

/** Which of the signature's arguments the `index`th one typed is, the last named one past the end. */
export function argumentShown(signature: Signature, index: number): number {
  const named: number[] = [];
  signature.args.forEach((arg, i) => {
    if (arg !== MORE_ARGS) named.push(i);
  });
  return named[Math.min(index, named.length - 1)] ?? 0;
}
