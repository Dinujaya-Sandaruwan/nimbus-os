/** Fonts, spacing, layout and theme for reading an EPUB. */
import { AlignJustify, AlignLeft, BookOpen, Minus, Plus, RectangleVertical, Rows3 } from 'lucide-react';

import { FONT_LIMITS, LINE_LIMITS, MARGIN_LIMITS, usePrefs, type EpubLayout, type FontChoice } from '../../shared/prefs';
import styles from '../../shared/panels.module.css';
import { ThemeRow } from '../../shared/reader/popovers';
import { Segmented, Stepper } from '../../shared/ui';

import { FONT_STACKS } from './frameStyles';

const clamp = (value: number, limits: { min: number; max: number }) =>
  Math.max(limits.min, Math.min(limits.max, value));

export function AppearancePopover({ fixedLayout }: { fixedLayout: boolean }) {
  const prefs = usePrefs();
  const set = prefs.set;
  const round = (value: number) => Math.round(value * 10) / 10;
  return (
    <div
      className={`${styles.popover} ${styles.appearance}`}
      role="dialog"
      aria-label="Appearance"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') event.stopPropagation();
      }}
    >
      <div className={styles.groupLabel}>Theme</div>
      <ThemeRow />
      {fixedLayout ? (
        <p className={styles.panelEmpty}>
          This book fixes its own layout, so its pages can't change font or spacing.
        </p>
      ) : (
        <>
          <div className={styles.groupLabel}>Layout</div>
          <Segmented<EpubLayout>
            label="Layout"
            value={prefs.layout}
            onChange={(layout) => {
              set({ layout });
            }}
            options={[
              { value: 'single', label: <RectangleVertical size={15} />, title: 'Single page' },
              { value: 'spread', label: <BookOpen size={15} />, title: 'Two pages' },
              { value: 'scroll', label: <Rows3 size={15} />, title: 'Continuous scroll' },
            ]}
          />
          <div className={styles.groupLabel}>Font</div>
          <div className={styles.fontList} role="radiogroup" aria-label="Font">
            {(Object.keys(FONT_STACKS) as FontChoice[]).map((font) => (
              <button
                key={font}
                type="button"
                role="radio"
                className={styles.fontItem}
                aria-checked={prefs.font === font}
                style={{ fontFamily: FONT_STACKS[font].stack ?? 'inherit' }}
                onClick={() => {
                  set({ font });
                }}
              >
                {FONT_STACKS[font].label}
              </button>
            ))}
          </div>
          <div className={styles.groupLabel}>Spacing</div>
          <Stepper
            label="Size"
            value={`${String(prefs.fontSize)} px`}
            downLabel={<span style={{ fontSize: 11 }}>A</span>}
            upLabel={<span style={{ fontSize: 16 }}>A</span>}
            onDown={() => {
              set({ fontSize: clamp(prefs.fontSize - 1, FONT_LIMITS) });
            }}
            onUp={() => {
              set({ fontSize: clamp(prefs.fontSize + 1, FONT_LIMITS) });
            }}
          />
          <Stepper
            label="Line spacing"
            value={prefs.lineHeight.toFixed(1)}
            downLabel={<Minus size={13} />}
            upLabel={<Plus size={13} />}
            onDown={() => {
              set({ lineHeight: clamp(round(prefs.lineHeight - 0.1), LINE_LIMITS) });
            }}
            onUp={() => {
              set({ lineHeight: clamp(round(prefs.lineHeight + 0.1), LINE_LIMITS) });
            }}
          />
          <Stepper
            label="Margins"
            value={`${String(prefs.margin)} px`}
            downLabel={<Minus size={13} />}
            upLabel={<Plus size={13} />}
            onDown={() => {
              set({ margin: clamp(prefs.margin - 8, MARGIN_LIMITS) });
            }}
            onUp={() => {
              set({ margin: clamp(prefs.margin + 8, MARGIN_LIMITS) });
            }}
          />
          <div className={styles.groupLabel}>Alignment</div>
          <Segmented<'left' | 'justify'>
            label="Alignment"
            value={prefs.justify ? 'justify' : 'left'}
            onChange={(value) => {
              set({ justify: value === 'justify' });
            }}
            options={[
              { value: 'left', label: <AlignLeft size={15} />, title: 'Align left' },
              { value: 'justify', label: <AlignJustify size={15} />, title: 'Justify' },
            ]}
          />
        </>
      )}
    </div>
  );
}
