import { emptyNumbering, numberLevels } from '../../../shared/model/numbering';
import type {
  AbstractNum,
  NumFormat,
  NumInstance,
  NumLevel,
  Numbering,
} from '../../../shared/model/types';
import { twipsToPt } from '../../../shared/model/units';
import { attr, childVal, kid, kids, numAttr, onOff } from '../xml';

import { readRun } from './properties';

/**
 * `numbering.xml` back to lists: each `w:abstractNum` a definition, each
 * `w:num` a list of it, with the levels it restarts. Word's ids stay as
 * they are, as strings, which is what paragraphs refer to.
 */

const FORMATS = new Set<string>([
  'bullet',
  'decimal',
  'decimalZero',
  'lowerLetter',
  'upperLetter',
  'lowerRoman',
  'upperRoman',
  'ordinal',
  'cardinalText',
  'ordinalText',
  'none',
]);

const ALIGN: Record<string, NumLevel['align']> = {
  left: 'left',
  start: 'left',
  center: 'center',
  right: 'right',
  end: 'right',
};

function readLevel(lvl: Element, fallback: NumLevel): NumLevel {
  const format = childVal(lvl, 'w:numFmt') ?? 'decimal';
  const ind = kid(kid(lvl, 'w:pPr'), 'w:ind');
  const indent = numAttr(ind, 'w:left') ?? numAttr(ind, 'w:start');
  const hanging = numAttr(ind, 'w:hanging');
  const suffix = childVal(lvl, 'w:suff');
  const level: NumLevel = {
    format: FORMATS.has(format) ? (format as NumFormat) : 'decimal',
    text: childVal(lvl, 'w:lvlText') ?? '',
    // Word counts from 0 when a level doesn't say.
    start: numAttr(kid(lvl, 'w:start'), 'w:val') ?? 0,
    align: ALIGN[childVal(lvl, 'w:lvlJc') ?? 'left'] ?? 'left',
    indent: indent !== undefined ? twipsToPt(indent) : fallback.indent,
    hanging: hanging !== undefined ? twipsToPt(hanging) : 0,
    suffix: suffix === 'space' || suffix === 'nothing' ? suffix : 'tab',
  };
  const run = readRun(kid(lvl, 'w:rPr')).run;
  if (Object.keys(run).length) level.run = run;
  if (onOff(lvl, 'w:isLgl')) level.legal = true;
  const style = childVal(lvl, 'w:pStyle');
  if (style) level.style = style;
  return level;
}

function readAbstract(node: Element, id: string): AbstractNum {
  const byLevel = new Map<number, Element>();
  for (const lvl of kids(node, 'w:lvl')) byLevel.set(numAttr(lvl, 'w:ilvl') ?? byLevel.size, lvl);
  const fallbacks = numberLevels();
  const last = Math.max(-1, ...[...byLevel.keys()].filter((i) => i < fallbacks.length));
  return {
    id,
    // Levels the file skips count as Word's plain ones.
    levels: fallbacks.slice(0, last + 1).map((fallback, i) => {
      const lvl = byLevel.get(i);
      return lvl ? readLevel(lvl, fallback) : fallback;
    }),
    multiLevel: childVal(node, 'w:multiLevelType') !== 'singleLevel',
  };
}

export function readNumbering(doc: Document | null): Numbering {
  const numbering = emptyNumbering();
  const root = doc?.documentElement;
  if (!root) return numbering;
  for (const node of kids(root, 'w:abstractNum')) {
    const id = attr(node, 'w:abstractNumId');
    if (id !== null) numbering.abstracts[id] = readAbstract(node, id);
  }
  for (const node of kids(root, 'w:num')) {
    const id = attr(node, 'w:numId');
    const abstractId = childVal(node, 'w:abstractNumId');
    // List 0 is Word's way of saying no list.
    if (id === null || id === '0' || abstractId === null || !numbering.abstracts[abstractId])
      continue;
    const num: NumInstance = { id, abstractId };
    const starts: Record<number, number> = {};
    for (const override of kids(node, 'w:lvlOverride')) {
      const level = numAttr(override, 'w:ilvl');
      const start = numAttr(kid(override, 'w:startOverride'), 'w:val');
      if (level !== undefined && start !== undefined) starts[level] = start;
    }
    if (Object.keys(starts).length) num.starts = starts;
    numbering.nums[id] = num;
  }
  return numbering;
}
