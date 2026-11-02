import { describe, expect, it } from 'vitest';

import { functionNames, getFunction } from '../functions/registry';
import '../functions/index';

import {
  allFunctionInfo,
  argHelpAt,
  argsFor,
  functionInfo,
  functionsIn,
  isOptionalArg,
  MORE_ARGS,
} from './index';

describe('function info', () => {
  it('covers every registered function, and only those', () => {
    const missing = functionNames().filter((name) => !functionInfo(name));
    expect(missing).toEqual([]);
    const unknown = allFunctionInfo().filter((info) => !getFunction(info.name));
    expect(unknown.map((info) => info.name)).toEqual([]);
  });

  it('names as many arguments as each function takes', () => {
    const wrong: string[] = [];
    for (const info of allFunctionInfo()) {
      const def = getFunction(info.name);
      if (!def) continue;
      const named = info.args.filter((arg) => arg !== MORE_ARGS);
      const required = named.filter((arg) => !isOptionalArg(arg)).length;
      const variadic = info.args.includes(MORE_ARGS);
      if (required !== def.minArgs || (!variadic && named.length !== def.maxArgs))
        wrong.push(`${info.name} ${String(required)}/${String(named.length)}`);
    }
    expect(wrong).toEqual([]);
  });

  it('gives every function a description and every argument a line', () => {
    for (const info of allFunctionInfo()) {
      expect(info.description, info.name).toMatch(/\.$/);
      for (const help of info.argHelp) expect(help, info.name).not.toBe('');
    }
  });

  it('files functions under their category', () => {
    expect(functionInfo('sum')?.category).toBe('Math & Trig');
    expect(functionInfo('VLOOKUP')?.category).toBe('Lookup & Reference');
    expect(functionInfo('NORMDIST')?.category).toBe('Compatibility');
    expect(functionInfo('NORM.DIST')?.category).toBe('Statistical');
    expect(functionsIn('Database')).toContain('DSUM');
    expect(functionsIn('Web')).toEqual(['ENCODEURL']);
    expect(functionsIn('Cube')).toEqual([]);
  });

  it('writes out repeating arguments as more are typed', () => {
    const sum = functionInfo('SUM');
    if (!sum) throw new Error('no SUM');
    expect(argsFor(sum, 1)).toEqual(['number1', '[number2]', '...']);
    expect(argsFor(sum, 4)).toEqual(['number1', '[number2]', '[number3]', '[number4]', '...']);
    const sumifs = functionInfo('SUMIFS');
    if (!sumifs) throw new Error('no SUMIFS');
    expect(argsFor(sumifs, 6).slice(5, 7)).toEqual(['[criteria_range3]', '[criteria3]']);
    expect(argHelpAt(sumifs, 5)).toBe(argHelpAt(sumifs, 3));
    expect(argHelpAt(sumifs, 6)).toBe(argHelpAt(sumifs, 4));
    const vlookup = functionInfo('VLOOKUP');
    if (!vlookup) throw new Error('no VLOOKUP');
    expect(argsFor(vlookup, 9)).toHaveLength(4);
    expect(argHelpAt(vlookup, 9)).toBe('');
  });
});
