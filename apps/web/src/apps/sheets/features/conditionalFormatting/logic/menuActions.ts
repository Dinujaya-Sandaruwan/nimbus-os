import type { RangeRef } from '../../../shared/model/address';
import {
  createColorScale,
  createDataBar,
  createIconSet,
  type CfRule,
  type IconSetName,
} from '../../../shared/model/conditionalFormat';
import type { Color } from '../../../shared/model/styles';

import type { QuickKind } from './quick';

/** What a pick from the Conditional Formatting menu asks for. */
export type CfMenuAction =
  | { kind: 'quick'; quick: QuickKind }
  /** More Rules...: New Formatting Rule, opened on the rule type the submenu is about. */
  | { kind: 'moreRules'; ruleType: 'cellValue' | 'topBottom' | 'values' }
  | { kind: 'dataBar'; color: Color; gradient: boolean }
  | { kind: 'colorScale'; colors: readonly Color[] }
  | { kind: 'iconSet'; set: IconSetName }
  | { kind: 'newRule' }
  | { kind: 'clear'; scope: 'selection' | 'sheet' }
  | { kind: 'manage' };

/** The rule a gallery pick makes straight away, or undefined for picks that open a dialog. */
export function galleryRule(action: CfMenuAction, ranges: RangeRef[]): CfRule | undefined {
  const base = { ranges, stopIfTrue: false };
  if (action.kind === 'dataBar')
    return { ...base, type: 'dataBar', dataBar: createDataBar(action.color, action.gradient) };
  if (action.kind === 'colorScale') {
    const [low = '#FFFFFF', second = '#FFFFFF', third] = action.colors;
    return {
      ...base,
      type: 'colorScale',
      colorScale:
        third === undefined ? createColorScale(low, second) : createColorScale(low, third, second),
    };
  }
  if (action.kind === 'iconSet')
    return { ...base, type: 'iconSet', iconSet: createIconSet(action.set) };
  return undefined;
}
