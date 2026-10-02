import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Popover } from '@/components/office/Popover';

import { iconCount, type IconSetName } from '../../../shared/model/conditionalFormat';
import { COLOR_SCALES, DATA_BAR_COLORS } from '../logic/galleries';
import type { CfMenuAction } from '../logic/menuActions';
import type { QuickKind } from '../logic/quick';

import { CfIconGlyph } from './CfIconGlyph';
import styles from './CfMenu.module.css';
import { ICON_SET_GROUPS } from './iconCatalog';

const HIGHLIGHT: readonly [QuickKind, string][] = [
  ['greaterThan', 'Greater Than...'],
  ['lessThan', 'Less Than...'],
  ['between', 'Between...'],
  ['equal', 'Equal To...'],
  ['textContains', 'Text that Contains...'],
  ['dateOccurring', 'A Date Occurring...'],
  ['duplicateValues', 'Duplicate Values...'],
];

const TOP_BOTTOM: readonly [QuickKind, string][] = [
  ['top', 'Top 10 Items...'],
  ['topPercent', 'Top 10%...'],
  ['bottom', 'Bottom 10 Items...'],
  ['bottomPercent', 'Bottom 10%...'],
  ['aboveAverage', 'Above Average...'],
  ['belowAverage', 'Below Average...'],
];

const toCss = (color: unknown) => (typeof color === 'string' ? color : '#638EC6');

function iconRow(set: IconSetName) {
  return Array.from({ length: iconCount(set) }, (_, i) => (
    <CfIconGlyph key={i} icon={{ set, index: iconCount(set) - 1 - i }} size={14} />
  ));
}

/**
 * Home > Conditional Formatting's menu: the Highlight Cells and Top/Bottom
 * Rules, the Data Bars, Color Scales and Icon Sets galleries, New Rule,
 * Clear Rules and Manage Rules. `onPick` hears what was chosen and the
 * menu closes; `onPreview` hears the gallery choice under the pointer, so
 * the grid can show it live, and undefined when the pointer leaves it.
 */
export function CfMenu({
  anchor,
  onClose,
  onPick,
  onPreview,
}: {
  anchor: HTMLElement;
  onClose: () => void;
  onPick: (action: CfMenuAction) => void;
  onPreview?: (action: CfMenuAction | undefined) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);

  const pick = (action: CfMenuAction) => {
    onPreview?.(undefined);
    onClose();
    onPick(action);
  };

  const item = (label: string, action: CfMenuAction, icon?: ReactNode) => (
    <div className={styles.item} key={label}>
      <button type="button" role="menuitem" className={styles.button} onClick={() => pick(action)}>
        {icon}
        {label}
      </button>
    </div>
  );

  const swatch = (label: string, action: CfMenuAction, children: ReactNode) => (
    <button
      key={label}
      type="button"
      role="menuitem"
      aria-label={label}
      title={label}
      className={styles.swatch}
      onMouseEnter={() => onPreview?.(action)}
      onMouseLeave={() => onPreview?.(undefined)}
      onFocus={() => onPreview?.(action)}
      onClick={() => pick(action)}
    >
      {children}
    </button>
  );

  const submenu = (label: string, children: ReactNode) => (
    <div className={styles.item} key={label} onMouseEnter={() => setOpen(label)}>
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open === label}
        className={styles.button}
        onClick={() => setOpen(open === label ? null : label)}
      >
        {label}
        <ChevronRight size={12} className={styles.arrow} />
      </button>
      {open === label && (
        <div className={styles.submenu} role="menu" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );

  const heading = (text: string) => (
    <div className={styles.heading} role="presentation">
      {text}
    </div>
  );

  const separator = <div className={styles.separator} role="separator" />;

  return (
    <Popover anchor={anchor} onClose={onClose} label="Conditional Formatting">
      <div className={styles.menu} role="menu" aria-label="Conditional Formatting">
        {submenu('Highlight Cells Rules', [
          ...HIGHLIGHT.map(([quick, label]) => item(label, { kind: 'quick', quick })),
          <div key="sep">{separator}</div>,
          item('More Rules...', { kind: 'moreRules', ruleType: 'cellValue' }),
        ])}
        {submenu('Top/Bottom Rules', [
          ...TOP_BOTTOM.map(([quick, label]) => item(label, { kind: 'quick', quick })),
          <div key="sep">{separator}</div>,
          item('More Rules...', { kind: 'moreRules', ruleType: 'topBottom' }),
        ])}
        {submenu(
          'Data Bars',
          <>
            {[true, false].map((gradient) => (
              <div key={String(gradient)}>
                {heading(gradient ? 'Gradient Fill' : 'Solid Fill')}
                <div className={styles.gallery}>
                  {DATA_BAR_COLORS.map(({ label, color }) =>
                    swatch(
                      `${gradient ? 'Gradient' : 'Solid'} Fill ${label}`,
                      { kind: 'dataBar', color, gradient },
                      <span
                        style={{
                          width: 24,
                          height: 12,
                          border: gradient ? `1px solid ${toCss(color)}` : undefined,
                          background: gradient
                            ? `linear-gradient(to right, ${toCss(color)}, #FFFFFF)`
                            : toCss(color),
                        }}
                      />,
                    ),
                  )}
                </div>
              </div>
            ))}
            {separator}
            {item('More Rules...', { kind: 'moreRules', ruleType: 'values' })}
          </>,
        )}
        {submenu(
          'Color Scales',
          <>
            <div className={styles.gallery} style={{ gridTemplateColumns: 'repeat(4, 34px)' }}>
              {COLOR_SCALES.map(({ label, colors }) =>
                swatch(
                  label,
                  { kind: 'colorScale', colors },
                  <span style={{ display: 'grid', width: 24 }}>
                    {[...colors].reverse().map((color, i) => (
                      <span
                        key={i}
                        style={{ height: 24 / colors.length, background: toCss(color) }}
                      />
                    ))}
                  </span>,
                ),
              )}
            </div>
            {separator}
            {item('More Rules...', { kind: 'moreRules', ruleType: 'values' })}
          </>,
        )}
        {submenu(
          'Icon Sets',
          <>
            {ICON_SET_GROUPS.map((group) => (
              <div key={group.title}>
                {heading(group.title)}
                <div className={`${styles.gallery ?? ''} ${styles.wide ?? ''}`}>
                  {group.sets.map(([set, label]) =>
                    swatch(label, { kind: 'iconSet', set }, iconRow(set)),
                  )}
                </div>
              </div>
            ))}
            {separator}
            {item('More Rules...', { kind: 'moreRules', ruleType: 'values' })}
          </>,
        )}
        {separator}
        {item('New Rule...', { kind: 'newRule' })}
        {submenu('Clear Rules', [
          item('Clear Rules from Selected Cells', { kind: 'clear', scope: 'selection' }),
          item('Clear Rules from Entire Sheet', { kind: 'clear', scope: 'sheet' }),
          <div className={styles.item} key="table">
            <button type="button" role="menuitem" className={styles.button} disabled>
              Clear Rules from This Table
            </button>
          </div>,
          <div className={styles.item} key="pivot">
            <button type="button" role="menuitem" className={styles.button} disabled>
              Clear Rules from This PivotTable
            </button>
          </div>,
        ])}
        {item('Manage Rules...', { kind: 'manage' })}
      </div>
    </Popover>
  );
}
