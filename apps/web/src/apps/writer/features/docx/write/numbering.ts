import type { NumLevel, Numbering, Theme } from '../../../shared/model/types';
import { el, part, val, xmlns } from '../xml';

import { runProperties, twips } from './properties';

/**
 * `numbering.xml`: each list definition as a `w:abstractNum`, then each
 * list as a `w:num` pointing at its definition, with the levels it
 * restarts. Word's ids are numbers, where Writer's may be any string.
 */

/** Numbers each list for Word, from 1, as `numIds` in the write context keeps them. */
export function wordNumIds(numbering: Numbering): Map<string, number> {
  return new Map(Object.keys(numbering.nums).map((id, i) => [id, i + 1]));
}

function level(value: NumLevel, index: number, theme: Theme): string {
  const run = value.run ? runProperties(value.run, theme) : '';
  return el(
    'w:lvl',
    { 'w:ilvl': index },
    val('w:start', value.start),
    val('w:numFmt', value.format),
    value.style && val('w:pStyle', value.style),
    value.legal && el('w:isLgl'),
    value.suffix !== 'tab' && val('w:suff', value.suffix),
    val('w:lvlText', value.text),
    val('w:lvlJc', value.align),
    el(
      'w:pPr',
      {},
      el('w:ind', { 'w:left': twips(value.indent), 'w:hanging': twips(value.hanging) }),
    ),
    run && `<w:rPr>${run}</w:rPr>`,
  );
}

export function numberingPart(
  numbering: Numbering,
  numIds: Map<string, number>,
  theme: Theme,
): string {
  const abstractIds = new Map(Object.keys(numbering.abstracts).map((id, i) => [id, i]));
  const abstracts = Object.values(numbering.abstracts).map((abstract) =>
    el(
      'w:abstractNum',
      { 'w:abstractNumId': abstractIds.get(abstract.id) },
      val('w:multiLevelType', abstract.multiLevel ? 'hybridMultilevel' : 'singleLevel'),
      abstract.levels.map((value, i) => level(value, i, theme)),
    ),
  );
  const nums = Object.values(numbering.nums)
    .filter((num) => abstractIds.has(num.abstractId))
    .map((num) =>
      el(
        'w:num',
        { 'w:numId': numIds.get(num.id) },
        val('w:abstractNumId', abstractIds.get(num.abstractId)),
        Object.entries(num.starts ?? {}).map(([index, start]) =>
          el('w:lvlOverride', { 'w:ilvl': index }, val('w:startOverride', start)),
        ),
      ),
    );
  return part(
    el(
      'w:numbering',
      { ...xmlns('w', 'r', 'mc', 'w14', 'w15'), 'mc:Ignorable': 'w14 w15' },
      abstracts,
      nums,
    ),
  );
}
