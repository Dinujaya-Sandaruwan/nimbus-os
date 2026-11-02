import {
  Bold,
  Italic,
  ListIndentDecrease,
  ListIndentIncrease,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
  Underline,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { ColorField } from '@/components/office/DialogFields';

import { runDeclarations, themeVars } from '../../shared/model/css';
import { FONT_NAMES, fontLabel } from '../../shared/model/fontBoxes';
import { FONT_SIZES } from '../../shared/model/fonts';
import type { Align, ParaProps, RunProps, Theme } from '../../shared/model/types';
import { declarationsStyle } from '../../shared/ui/declarations';

import styles from './StyleDialog.module.css';

/** How far the dialog's spacing buttons move a paragraph's space before, in points. */
const SPACE_STEP = 6;
/** How far its indent buttons move the left indent: half an inch. */
const INDENT_STEP = 36;

function Toggle({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** A list's choices, with the value itself added when it isn't one of them. */
function withValue(value: string, options: (readonly [string, string])[]) {
  return options.some(([option]) => option === value)
    ? options
    : [[value, value] as const, ...options];
}

const ALIGNS: [Align, string, ReactNode][] = [
  ['left', 'Align Left', <TextAlignStart key="left" size={14} />],
  ['center', 'Center', <TextAlignCenter key="center" size={14} />],
  ['right', 'Align Right', <TextAlignEnd key="right" size={14} />],
  ['justify', 'Justify', <TextAlignJustify key="justify" size={14} />],
];

const LINES: [number, string][] = [
  [1, 'Single Space'],
  [1.5, '1.5 Space'],
  [2, 'Double Space'],
];

interface Props {
  theme: Theme;
  /** The style's full formatting, which the controls show. */
  para: ParaProps;
  run: RunProps;
  /** Character styles have no paragraph formatting. */
  character: boolean;
  onRun: (run: RunProps) => void;
  onPara: (para: ParaProps) => void;
}

/** The style dialog's Formatting row: the Home tab's common font and paragraph buttons. */
export function StyleFormatting({ theme, para, run, character, onRun, onPara }: Props) {
  const font = run.font ?? '+body';
  const size = String(run.size ?? 11);
  const fonts = withValue(font, [
    ['+heading', fontLabel('+heading', theme)],
    ['+body', fontLabel('+body', theme)],
    ...FONT_NAMES.map((name) => [name, name] as const),
  ]);
  const sizes = withValue(
    size,
    FONT_SIZES.map((value) => [String(value), String(value)] as const),
  );
  const line = (para.lineRule ?? 'auto') === 'auto' ? para.line : undefined;

  return (
    <div className={styles.formatting}>
      <div className={styles.row}>
        <select
          className={styles.font}
          aria-label="Font"
          value={font}
          onChange={(event) => onRun({ font: event.target.value })}
        >
          {fonts.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <select
          className={styles.size}
          aria-label="Font Size"
          value={size}
          onChange={(event) => onRun({ size: Number(event.target.value) })}
        >
          {sizes.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <Toggle label="Bold" pressed={Boolean(run.bold)} onClick={() => onRun({ bold: !run.bold })}>
          <Bold size={14} />
        </Toggle>
        <Toggle
          label="Italic"
          pressed={Boolean(run.italic)}
          onClick={() => onRun({ italic: !run.italic })}
        >
          <Italic size={14} />
        </Toggle>
        <Toggle
          label="Underline"
          pressed={Boolean(run.underline && run.underline !== 'none')}
          onClick={() =>
            onRun({ underline: run.underline && run.underline !== 'none' ? 'none' : 'single' })
          }
        >
          <Underline size={14} />
        </Toggle>
        <div className={styles.color}>
          <ColorField
            label="Font color"
            value={run.color ?? 'auto'}
            theme={theme}
            none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
            onChange={(color) => onRun({ color })}
          />
        </div>
      </div>
      <div className={styles.row} role="group" aria-label="Paragraph">
        {ALIGNS.map(([align, label, icon]) => (
          <Toggle
            key={align}
            label={label}
            disabled={character}
            pressed={(para.align ?? 'left') === align}
            onClick={() => onPara({ align })}
          >
            {icon}
          </Toggle>
        ))}
        <span className={styles.gap} />
        {LINES.map(([value, label]) => (
          <Toggle
            key={value}
            label={label}
            disabled={character}
            pressed={line === value}
            onClick={() => onPara({ line: value, lineRule: 'auto' })}
          >
            <span className={styles.word}>{value === 1 ? '1' : value === 2 ? '2' : '1½'}</span>
          </Toggle>
        ))}
        <span className={styles.gap} />
        <Toggle
          label="Increase Paragraph Spacing"
          disabled={character}
          onClick={() => onPara({ spaceBefore: (para.spaceBefore ?? 0) + SPACE_STEP })}
        >
          <span className={styles.word}>¶+</span>
        </Toggle>
        <Toggle
          label="Decrease Paragraph Spacing"
          disabled={character}
          onClick={() => onPara({ spaceBefore: Math.max(0, (para.spaceBefore ?? 0) - SPACE_STEP) })}
        >
          <span className={styles.word}>¶−</span>
        </Toggle>
        <span className={styles.gap} />
        <Toggle
          label="Decrease Indent"
          disabled={character}
          onClick={() => onPara({ indentLeft: Math.max(0, (para.indentLeft ?? 0) - INDENT_STEP) })}
        >
          <ListIndentDecrease size={14} />
        </Toggle>
        <Toggle
          label="Increase Indent"
          disabled={character}
          onClick={() => onPara({ indentLeft: (para.indentLeft ?? 0) + INDENT_STEP })}
        >
          <ListIndentIncrease size={14} />
        </Toggle>
      </div>
    </div>
  );
}

const repeat = (text: string, times: number) => Array.from({ length: times }, () => text).join(' ');

/**
 * The style dialog's preview, as Word draws it: the style's sample text
 * between grey paragraphs, or inside a grey one for a character style.
 */
export function StylePreview({
  theme,
  para,
  run,
  character,
  text,
}: {
  theme: Theme;
  para: ParaProps;
  run: RunProps;
  character: boolean;
  /** What the sample says: the style's name in the short dialog, Sample Text otherwise. */
  text?: string;
}) {
  const sample = declarationsStyle(runDeclarations(run));
  return (
    <div className={styles.preview} style={themeVars(theme)} aria-hidden>
      <p className={styles.ghost}>{repeat('Previous Paragraph', 10)}</p>
      {character ? (
        <p className={styles.ghost}>
          {repeat('Paragraph Being Modified', 2)}{' '}
          <span style={sample} className={styles.sample}>
            {text ?? repeat('Sample Text', 3)}
          </span>{' '}
          {repeat('Paragraph Being Modified', 2)}
        </p>
      ) : (
        <p
          className={styles.sample}
          style={{
            ...sample,
            textAlign: para.align ?? 'left',
            paddingLeft: (para.indentLeft ?? 0) / 2,
          }}
        >
          {text ?? repeat('Sample Text', 12)}
        </p>
      )}
      <p className={styles.ghost}>{repeat('Following Paragraph', 10)}</p>
    </div>
  );
}
