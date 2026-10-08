import { Check, Section, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import type { CellStyle, HorizontalAlign, VerticalAlign } from '../../../shared/model/styles';
import { MAX_INDENT } from '../cellFormat';

import styles from './FormatCells.module.css';
import type { TabProps } from './formatCells';
import { VERTICAL_TEXT } from './orientation';
import { OrientationDial } from './OrientationDial';

const HORIZONTAL: readonly (readonly [HorizontalAlign, string])[] = [
  ['general', 'General'],
  ['left', 'Left (Indent)'],
  ['center', 'Center'],
  ['right', 'Right (Indent)'],
  ['fill', 'Fill'],
  ['justify', 'Justify'],
  ['centerContinuous', 'Center Across Selection'],
  ['distributed', 'Distributed (Indent)'],
];

const VERTICAL: readonly (readonly [VerticalAlign, string])[] = [
  ['top', 'Top'],
  ['center', 'Center'],
  ['bottom', 'Bottom'],
  ['justify', 'Justify'],
  ['distributed', 'Distributed'],
];

const DIRECTIONS: readonly (readonly [CellStyle['readingOrder'], string])[] = [
  ['context', 'Context'],
  ['ltr', 'Left-to-Right'],
  ['rtl', 'Right-to-Left'],
];

/** Alignments that take an indent, as Excel allows it. */
const INDENTED: readonly HorizontalAlign[] = ['left', 'right', 'distributed'];

const wholeNumber = (text: string) => (/^-?\d+$/.test(text.trim()) ? Number(text) : null);

/** Format Cells ▸ Alignment: where text sits in its cell, which way it runs, and merging. */
export function AlignmentTab({
  style,
  mixed,
  change,
  merged,
  onMerge,
}: TabProps & {
  /** Merge cells: true, false, undefined when part is merged, null to leave it out. */
  merged: boolean | undefined | null;
  onMerge: (merge: boolean) => void;
}) {
  const shown = <K extends keyof CellStyle>(key: K) => (mixed(key) ? undefined : style[key]);
  const indentable = INDENTED.includes(style.hAlign);
  const rotation = shown('rotation');

  return (
    <div className={styles.columns}>
      <div className={styles.stack}>
        <Section title="Text alignment">
          <div className={styles.row}>
            <Select
              label="Horizontal:"
              value={shown('hAlign') ?? ''}
              options={HORIZONTAL}
              onChange={(value) => {
                const hAlign = value as HorizontalAlign;
                change(INDENTED.includes(hAlign) ? { hAlign } : { hAlign, indent: 0 });
              }}
            />
            <SpinField
              label="Indent:"
              value={shown('indent')}
              format={String}
              parse={wholeNumber}
              step={1}
              min={0}
              max={MAX_INDENT}
              disabled={!indentable && style.hAlign !== 'general'}
              onChange={(indent) =>
                change(
                  style.hAlign === 'general' && indent > 0
                    ? { hAlign: 'left', indent }
                    : { indent },
                )
              }
            />
          </div>
          <div className={styles.row}>
            <Select
              label="Vertical:"
              value={shown('vAlign') ?? ''}
              options={VERTICAL}
              onChange={(value) => change({ vAlign: value as VerticalAlign })}
            />
            <span />
          </div>
        </Section>
        <Section title="Text control">
          <Check
            label="Wrap text"
            checked={shown('wrap')}
            onChange={(wrap) => change(wrap ? { wrap, shrink: false } : { wrap })}
          />
          <Check
            label="Shrink to fit"
            checked={shown('shrink')}
            disabled={style.wrap}
            onChange={(shrink) => change({ shrink })}
          />
          {merged !== null && <Check label="Merge cells" checked={merged} onChange={onMerge} />}
        </Section>
        <Section title="Right-to-left">
          <Select
            label="Text direction:"
            value={shown('readingOrder') ?? ''}
            options={DIRECTIONS}
            onChange={(value) => change({ readingOrder: value as CellStyle['readingOrder'] })}
          />
        </Section>
      </div>
      <div className={`${styles.stack} ${styles.narrow}`}>
        <Section title="Orientation">
          <OrientationDial rotation={rotation} onRotate={(next) => change({ rotation: next })} />
          <SpinField
            label="Degrees"
            value={rotation === VERTICAL_TEXT ? 0 : rotation}
            format={String}
            parse={wholeNumber}
            step={1}
            min={-90}
            max={90}
            onChange={(degrees) => change({ rotation: degrees })}
          />
        </Section>
      </div>
    </div>
  );
}
