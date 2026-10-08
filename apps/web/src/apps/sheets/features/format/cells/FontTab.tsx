import { useState } from 'react';

import { Check, ColorField, ListPicker, Section, Select } from '@/components/office/DialogFields';
import { OFFICE_THEME } from '@/components/office/theme';

import { DEFAULT_STYLE, type CellStyle, type Underline } from '../../../shared/model/styles';
import { cssFont, textDecoration } from '../../../shared/render/cellCss';
import { cssColor } from '../../../shared/render/colors';
import { fromOfficeColor, toOfficeColor } from '../../../shared/render/officeColor';
import { FONT_SIZES, parseFontSize } from '../cellFormat';
import { FONT_NAMES, THEME_FONTS } from '../formatLists';

import styles from './FormatCells.module.css';
import type { TabProps } from './formatCells';

const FONT_STYLES = ['Regular', 'Italic', 'Bold', 'Bold Italic'] as const;

const UNDERLINES: readonly (readonly [Underline, string])[] = [
  ['none', 'None'],
  ['single', 'Single'],
  ['double', 'Double'],
  ['singleAccounting', 'Single Accounting'],
  ['doubleAccounting', 'Double Accounting'],
];

const AUTOMATIC = { label: 'Automatic', value: 'auto', swatch: '#000000' };

/** The font list: the theme's fonts named for their part first, then the rest. */
const FONT_OPTIONS = [
  ...THEME_FONTS.map(([name, hint]) => ({
    value: `theme-${name}`,
    text: `${name} ${hint}`,
    style: { fontFamily: name },
  })),
  ...FONT_NAMES.map((name) => ({ value: name, text: name, style: { fontFamily: name } })),
];

const fontStyleOf = (style: Pick<CellStyle, 'bold' | 'italic'>) =>
  FONT_STYLES[(style.bold ? 2 : 0) + (style.italic ? 1 : 0)] ?? 'Regular';

/** The font a name typed or picked means: the theme's entries name their font first. */
const fontNamed = (text: string) => text.replace(/\s+\((Headings|Body)\)$/, '').trim();

/** Properties the Normal font check box puts back. */
const NORMAL_FONT: readonly (keyof CellStyle)[] = [
  'fontName',
  'fontSize',
  'bold',
  'italic',
  'underline',
  'strike',
  'fontColor',
  'vertAlign',
];

/** Format Cells ▸ Font: the typeface, its size and style, colour and effects, with a preview. */
export function FontTab({ style, mixed, change }: TabProps) {
  const [fontText, setFontText] = useState(() => (mixed('fontName') ? '' : style.fontName));
  const [styleText, setStyleText] = useState(() =>
    mixed('bold') || mixed('italic') ? '' : fontStyleOf(style),
  );
  const [sizeText, setSizeText] = useState(() => (mixed('fontSize') ? '' : String(style.fontSize)));
  const normal = NORMAL_FONT.every(
    (key) => !mixed(key) && JSON.stringify(style[key]) === JSON.stringify(DEFAULT_STYLE[key]),
  );
  const effect = (key: 'strike') => (mixed(key) ? undefined : style[key]);
  const vertAlign = mixed('vertAlign') ? undefined : style.vertAlign;

  return (
    <div className={styles.stack}>
      <div className={styles.columns}>
        <ListPicker
          label="Font:"
          text={fontText}
          options={FONT_OPTIONS}
          autoFocus
          onText={(text) => {
            setFontText(text);
            const name = fontNamed(text);
            if (name) change({ fontName: name });
          }}
        />
        <div className={styles.narrow}>
          <ListPicker
            label="Font style:"
            text={styleText}
            options={FONT_STYLES.map((name) => ({ value: name, text: name }))}
            onText={(text) => {
              setStyleText(text);
              const index = FONT_STYLES.findIndex(
                (name) => name.toLowerCase() === text.trim().toLowerCase(),
              );
              if (index >= 0) change({ bold: index >= 2, italic: index % 2 === 1 });
            }}
          />
        </div>
        <div style={{ flex: '0 0 70px' }}>
          <ListPicker
            label="Size:"
            text={sizeText}
            options={FONT_SIZES.map((size) => ({ value: String(size), text: String(size) }))}
            onText={(text) => {
              setSizeText(text);
              const size = parseFontSize(text);
              if (size !== null) change({ fontSize: size });
            }}
          />
        </div>
      </div>
      <div className={styles.columns}>
        <Select
          label="Underline:"
          value={mixed('underline') ? '' : style.underline}
          options={UNDERLINES}
          onChange={(value) => change({ underline: value as Underline })}
        />
        <div className={styles.row}>
          <ColorField
            label="Color:"
            value={mixed('fontColor') ? undefined : (toOfficeColor(style.fontColor) ?? 'auto')}
            theme={OFFICE_THEME}
            none={AUTOMATIC}
            onChange={(color) => change({ fontColor: fromOfficeColor(color) })}
          />
          <div style={{ paddingBottom: 4 }}>
            <Check
              label="Normal font"
              checked={normal}
              onChange={(on) => {
                if (!on) return;
                const reset: Partial<CellStyle> = {};
                for (const key of NORMAL_FONT) Object.assign(reset, { [key]: DEFAULT_STYLE[key] });
                change(reset);
                setFontText(DEFAULT_STYLE.fontName);
                setStyleText('Regular');
                setSizeText(String(DEFAULT_STYLE.fontSize));
              }}
            />
          </div>
        </div>
      </div>
      <div className={styles.columns}>
        <Section title="Effects">
          <Check
            label="Strikethrough"
            checked={effect('strike')}
            onChange={(strike) => change({ strike })}
          />
          <Check
            label="Superscript"
            checked={vertAlign === undefined ? undefined : vertAlign === 'superscript'}
            onChange={(on) => change({ vertAlign: on ? 'superscript' : 'baseline' })}
          />
          <Check
            label="Subscript"
            checked={vertAlign === undefined ? undefined : vertAlign === 'subscript'}
            onChange={(on) => change({ vertAlign: on ? 'subscript' : 'baseline' })}
          />
        </Section>
        <Section title="Preview">
          <div
            className={styles.fontPreview}
            data-testid="font-preview"
            style={{
              font: cssFont(style, 1),
              textDecoration: textDecoration(style),
              color: cssColor(style.fontColor, '#000000'),
            }}
          >
            <span
              style={{
                verticalAlign:
                  style.vertAlign === 'superscript'
                    ? 'super'
                    : style.vertAlign === 'subscript'
                      ? 'sub'
                      : undefined,
                fontSize: style.vertAlign === 'baseline' ? undefined : '70%',
              }}
            >
              AaBbCcYyZz
            </span>
          </div>
        </Section>
      </div>
      <p className={styles.note}>
        This is a TrueType font. The same font will be used on both your printer and your screen.
      </p>
    </div>
  );
}
