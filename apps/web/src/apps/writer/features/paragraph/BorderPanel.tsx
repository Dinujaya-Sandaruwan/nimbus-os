import type { CSSProperties, ReactNode } from 'react';

import { resolveColor } from '@/components/office/color';
import { ColorField, Select } from '@/components/office/DialogFields';

import { borderCss } from '../../shared/model/css';
import type { Border, Theme } from '../../shared/model/types';

import { drawn } from './borderGroups';
import { BorderIcon } from './BorderIcon';
import type { BorderChoice, BorderSide } from './borders';
import {
  clickSide,
  LINE_STYLES,
  LINE_WIDTHS,
  pickPen,
  pickSetting,
  widthLabel,
  type BorderDraft,
  type BoxSetting,
  type Spacing,
} from './bordersShading';
import styles from './BordersShadingDialog.module.css';

/** What the preview shows the borders around. */
export type PreviewKind = 'paragraph' | 'text' | 'page';

const SETTINGS: readonly (readonly [BoxSetting, string])[] = [
  ['none', 'None'],
  ['box', 'Box'],
  ['custom', 'Custom'],
];

const SIDE_LABELS: Record<BorderSide, string> = {
  top: 'Top Border',
  bottom: 'Bottom Border',
  left: 'Left Border',
  right: 'Right Border',
  between: 'Inside Border',
};

const SIDE_ICONS: Record<BorderSide, BorderChoice> = {
  top: 'top',
  bottom: 'bottom',
  left: 'left',
  right: 'right',
  between: 'inside',
};

/** A border drawn in the dialog, in the document's own colours. */
function cssOf(border: Border | undefined, theme: Theme): string | undefined {
  if (!drawn(border)) return undefined;
  return (
    borderCss({ ...border, color: resolveColor(border.color, theme) ?? '#000000' }) ?? undefined
  );
}

/** The Setting buttons' pictures: a page of lines, boxed or not. */
function SettingIcon({ setting }: { setting: BoxSetting }) {
  return (
    <svg width={28} height={28} viewBox="0 0 28 28" fill="none" aria-hidden>
      <path d="M8 9h12M8 12h12M8 15h12M8 18h8" stroke="currentColor" strokeOpacity={0.4} />
      {setting === 'box' && <rect x={4.5} y={4.5} width={19} height={19} stroke="currentColor" />}
      {setting === 'custom' && <path d="M4.5 4.5h19M4.5 23.5h19" stroke="currentColor" />}
    </svg>
  );
}

/** Grey lines standing for text. */
const Lines = ({ count }: { count: number }) =>
  Array.from({ length: count }, (_, index) => <div key={index} className={styles.line} />);

function Preview({ kind, draft, theme }: { kind: PreviewKind; draft: BorderDraft; theme: Theme }) {
  const { borders } = draft;
  const box: CSSProperties = {
    borderTop: cssOf(borders.top, theme),
    borderBottom: cssOf(borders.bottom, theme),
    borderLeft: cssOf(borders.left, theme),
    borderRight: cssOf(borders.right, theme),
  };
  if (kind === 'text')
    return (
      <div className={styles.sample}>
        <Lines count={2} />
        <div className={styles.textRow}>
          <span className={styles.word} />
          <span className={styles.boxed} style={box}>
            <span className={styles.word} />
          </span>
          <span className={styles.word} />
        </div>
        <Lines count={2} />
      </div>
    );
  if (kind === 'page')
    return (
      <div className={styles.sheet}>
        <div className={styles.pageBox} style={box} />
        <div className={styles.pageText}>
          <Lines count={7} />
        </div>
      </div>
    );
  return (
    <div className={styles.sample}>
      <div className={styles.paraBox} style={box}>
        <Lines count={3} />
        <div className={styles.between} style={{ borderTop: cssOf(borders.between, theme) }}>
          <Lines count={3} />
        </div>
      </div>
    </div>
  );
}

/** A side's toggle beside the preview. */
function SideButton({
  side,
  draft,
  disabled,
  onClick,
}: {
  side: BorderSide;
  draft: BorderDraft;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.side}
      aria-label={SIDE_LABELS[side]}
      aria-pressed={drawn(draft.borders[side])}
      disabled={disabled}
      onClick={onClick}
    >
      <BorderIcon choice={SIDE_ICONS[side]} />
    </button>
  );
}

/**
 * The Borders and Page Border tabs: Setting down the left, the pen in the
 * middle, and a preview whose side buttons draw or take away each side.
 */
export function BorderPanel({
  kind,
  draft,
  theme,
  sides,
  space,
  applyTo,
  onChange,
}: {
  kind: PreviewKind;
  draft: BorderDraft;
  theme: Theme;
  /** The sides the preview has buttons for. */
  sides: readonly BorderSide[];
  space: Spacing;
  /** The Apply to box under the preview. */
  applyTo: ReactNode;
  onChange: (draft: BorderDraft) => void;
}) {
  // Text takes one box, so it has no Custom sides.
  const boxOnly = kind === 'text';
  const side = (name: BorderSide) =>
    sides.includes(name) && (
      <SideButton
        side={name}
        draft={draft}
        disabled={boxOnly}
        onClick={() => onChange(clickSide(draft, name, space))}
      />
    );

  return (
    <div className={styles.panel}>
      <div className={styles.settings} role="radiogroup" aria-label="Setting">
        <span className={styles.heading}>Setting:</span>
        {SETTINGS.map(([setting, label]) => (
          <button
            key={setting}
            type="button"
            role="radio"
            className={styles.setting}
            aria-checked={draft.setting === setting}
            disabled={boxOnly && setting === 'custom'}
            onClick={() => onChange(pickSetting(draft, setting, space))}
          >
            <SettingIcon setting={setting} />
            {label}
          </button>
        ))}
      </div>
      <div className={styles.pen}>
        <span className={styles.heading} id="border-style">
          Style:
        </span>
        <div className={styles.styles} role="listbox" aria-labelledby="border-style">
          {LINE_STYLES.map(([style, label]) => (
            <div
              key={style}
              role="option"
              aria-label={label}
              aria-selected={draft.pen.style === style}
              className={styles.style}
              onClick={() => onChange(pickPen(draft, { style }, space))}
            >
              <span
                className={styles.stroke}
                style={{
                  borderTop: borderCss({ style, width: 1, color: '#000000', space: 0 }) ?? '',
                }}
              />
            </div>
          ))}
        </div>
        <ColorField
          label="Color:"
          value={draft.pen.color}
          theme={theme}
          none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
          onChange={(color) => onChange(pickPen(draft, { color }, space))}
        />
        <Select
          label="Width:"
          value={String(draft.pen.width)}
          options={LINE_WIDTHS.map((width) => [String(width), widthLabel(width)] as const)}
          onChange={(width) => onChange(pickPen(draft, { width: Number(width) }, space))}
        />
      </div>
      <div className={styles.previewColumn}>
        <span className={styles.heading}>Preview</span>
        <span className={styles.hint}>
          {boxOnly ? 'Text takes a box on all four sides' : 'Click the buttons to apply borders'}
        </span>
        <div className={styles.previewGrid}>
          <div className={styles.sideColumn}>
            {side('top')}
            {side('between')}
            {side('bottom')}
          </div>
          <div className={styles.preview}>
            <Preview kind={kind} draft={draft} theme={theme} />
          </div>
          <div />
          <div className={styles.sideRow}>
            {side('left')}
            {side('right')}
          </div>
        </div>
        {applyTo}
      </div>
    </div>
  );
}
