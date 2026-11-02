import {
  AArrowDown,
  AArrowUp,
  Baseline,
  Bold,
  Grid2x2,
  Italic,
  PaintBucket,
  Strikethrough,
  Underline,
} from 'lucide-react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { ComboBox, type ComboSection } from '@/components/office/ComboBox';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import { Row, RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import { OFFICE_THEME } from '@/components/office/theme';
import type { MenuEntry } from '@/shell/menu/types';

import { fontFamily } from '../../shared/render/fonts';
import { fromOfficeColor, toOfficeColor } from '../../shared/render/officeColor';
import { useSheets, useSheetsStore, useSwatch } from '../../shared/store/store';

import { applyBorders, BORDER_KINDS, type BorderKind } from './borders';
import {
  activeStyle,
  FONT_SIZES,
  formatCells,
  growFont,
  parseFontSize,
  setFillColor,
  setFontColor,
  toggleFont,
  toggleUnderline,
} from './cellFormat';
import { openFormatCells } from './cells/formatCells';
import { FORMAT_KEYS } from './formatKeys';

import { completeFont, FONT_NAMES, THEME_FONTS } from './formatLists';

function FontBoxes() {
  const store = useSheetsStore();
  const style = useSheets(activeStyle);
  const done = () => store.getState().focus();

  const fontSections = (): ComboSection[] => [
    {
      title: 'Theme Fonts',
      options: THEME_FONTS.map(([name, hint]) => ({
        value: name,
        text: name,
        hint,
        style: { fontFamily: fontFamily(name) },
      })),
    },
    {
      title: 'All Fonts',
      options: FONT_NAMES.map((name) => ({
        value: name,
        text: name,
        style: { fontFamily: fontFamily(name) },
        selected: style.fontName === name,
      })),
    },
  ];
  const sizeSections = (): ComboSection[] => [
    {
      options: FONT_SIZES.map((size) => ({
        value: String(size),
        text: String(size),
        selected: style.fontSize === size,
      })),
    },
  ];
  const setFont = (name: string) => {
    if (name.trim()) formatCells(store, 'Font', { fontName: name.trim() });
  };
  const setSize = (text: string) => {
    const size = parseFontSize(text);
    if (size !== null) formatCells(store, 'Font Size', { fontSize: size });
  };

  return (
    <>
      <ComboBox
        label="Font"
        value={style.fontName}
        width={132}
        tip="Pick a new font for the text."
        sections={fontSections}
        complete={completeFont}
        onPick={setFont}
        onCommit={setFont}
        onDone={done}
      />
      <ComboBox
        label="Font Size"
        value={String(style.fontSize)}
        width={48}
        tip="Change the size of the text."
        sections={sizeSections}
        onPick={setSize}
        onCommit={setSize}
        onDone={done}
      />
    </>
  );
}

/** Font Color and Fill Color: the palette, and the last colour picked on a click. */
function ColorButtons() {
  const store = useSheetsStore();
  const style = useSheets(activeStyle);
  const [pen, setPen] = useSwatch('fontColor', '#ff0000');
  const [paint, setPaint] = useSwatch('fill', '#ffff00');
  const fillValue = style.fill?.pattern === 'solid' ? toOfficeColor(style.fill.color) : undefined;
  return (
    <>
      <RibbonButton
        label="Fill Color"
        icon={
          <ColorIcon
            icon={<PaintBucket size={16} />}
            color={resolveColor(paint, OFFICE_THEME) ?? '#ffff00'}
          />
        }
        tip={`Color the background of cells to make them stand out. (${colorLabel(paint)})`}
        split
        onClick={() => setFillColor(store, fromOfficeColor(paint))}
        panel={(close) => (
          <ColorPalette
            theme={OFFICE_THEME}
            value={fillValue}
            none={{ label: 'No Fill', value: 'none' }}
            onPick={(color) => {
              close();
              const picked = fromOfficeColor(color);
              if (picked !== null) setPaint(color);
              setFillColor(store, picked);
            }}
          />
        )}
      />
      <RibbonButton
        label="Font Color"
        icon={
          <ColorIcon
            icon={<Baseline size={16} />}
            color={resolveColor(pen, OFFICE_THEME) ?? '#000000'}
          />
        }
        tip={`Change the color of the text. (${colorLabel(pen)})`}
        split
        onClick={() => setFontColor(store, fromOfficeColor(pen))}
        panel={(close) => (
          <ColorPalette
            theme={OFFICE_THEME}
            value={toOfficeColor(style.fontColor)}
            none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
            onPick={(color) => {
              close();
              const picked = fromOfficeColor(color);
              if (picked !== null) setPen(color);
              setFontColor(store, picked);
            }}
          />
        )}
      />
    </>
  );
}

/** Home ▸ Font: the font, size, emphasis, borders and colours of the selected cells. */
export function FontGroup() {
  const store = useSheetsStore();
  const style = useSheets(activeStyle);
  // The Borders button draws whichever border was picked from it last.
  const [border, setBorder] = useSwatch('borders', 'bottom');
  const lastBorder: readonly [BorderKind, string] = BORDER_KINDS.find(
    ([kind]) => kind === border,
  ) ?? ['bottom', 'Bottom Border'];

  const underlineMenu = (): MenuEntry[] => [
    {
      label: 'Underline',
      checked: style.underline === 'single',
      onSelect: () => toggleUnderline(store, 'single'),
    },
    {
      label: 'Double Underline',
      checked: style.underline === 'double',
      onSelect: () => toggleUnderline(store, 'double'),
    },
  ];
  const borderMenu = (): MenuEntry[] => [
    { type: 'header', label: 'Borders' },
    ...BORDER_KINDS.flatMap(([kind, label]): MenuEntry[] => [
      ...(kind === 'none' || kind === 'bottomDouble' ? [{ type: 'separator' } as MenuEntry] : []),
      {
        label,
        onSelect: () => {
          setBorder(kind);
          applyBorders(store, kind);
        },
      },
    ]),
  ];

  return (
    <RibbonGroup
      label="Font"
      launcher={{ label: 'Font Settings', onClick: () => openFormatCells(store, 'font') }}
    >
      <Rows>
        <Row>
          <FontBoxes />
          <RibbonButton
            label="Increase Font Size"
            icon={<AArrowUp size={16} />}
            tip="Make the text a bit bigger."
            onClick={() => growFont(store, 1)}
          />
          <RibbonButton
            label="Decrease Font Size"
            icon={<AArrowDown size={16} />}
            tip="Make the text a bit smaller."
            onClick={() => growFont(store, -1)}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Bold"
            icon={<Bold size={16} />}
            keys={FORMAT_KEYS.bold}
            tip="Make the text bold."
            pressed={style.bold}
            onClick={() => toggleFont(store, 'bold')}
          />
          <RibbonButton
            label="Italic"
            icon={<Italic size={16} />}
            keys={FORMAT_KEYS.italic}
            tip="Italicize the text."
            pressed={style.italic}
            onClick={() => toggleFont(store, 'italic')}
          />
          <RibbonButton
            label="Underline"
            icon={<Underline size={16} />}
            keys={FORMAT_KEYS.underline}
            tip="Underline the text."
            pressed={style.underline !== 'none'}
            split
            menu={underlineMenu}
            onClick={() => toggleUnderline(store, 'single')}
          />
          <RibbonButton
            label="Strikethrough"
            icon={<Strikethrough size={16} />}
            keys={FORMAT_KEYS.strike}
            tip="Cross the text out by drawing a line through it."
            pressed={style.strike}
            onClick={() => toggleFont(store, 'strike')}
          />
          <RibbonButton
            label="Borders"
            icon={<Grid2x2 size={16} />}
            tip={`Format the borders of the selected cells. (${lastBorder[1]})`}
            split
            menu={borderMenu}
            onClick={() => applyBorders(store, lastBorder[0])}
          />
          <ColorButtons />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
