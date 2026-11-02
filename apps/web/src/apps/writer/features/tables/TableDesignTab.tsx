import { Grid2x2, PaintBucket, PenLine } from 'lucide-react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, useSwatch, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { BorderStyle } from '../../shared/model/types';
import { LINE_WEIGHTS, weightLabel } from '../../shared/model/units';

import {
  applyBorders,
  cellAt,
  setCells,
  setTableAttrs,
  tableAt,
  type BorderKind,
  type TableLook,
} from './tableCommands';
import { TableStyleGallery } from './TableStyleGallery';

const OPTIONS: readonly (readonly [keyof TableLook, string])[] = [
  ['firstRow', 'Header Row'],
  ['firstColumn', 'First Column'],
  ['lastRow', 'Total Row'],
  ['lastColumn', 'Last Column'],
  ['bandedRows', 'Banded Rows'],
  ['bandedColumns', 'Banded Columns'],
];

const PEN_STYLES: readonly (readonly [BorderStyle, string])[] = [
  ['single', 'Single line'],
  ['double', 'Double line'],
  ['dotted', 'Dotted line'],
  ['dashed', 'Dashed line'],
  ['dotDash', 'Dot and dash'],
];

const KINDS: readonly (readonly [BorderKind, string])[] = [
  ['bottom', 'Bottom Border'],
  ['top', 'Top Border'],
  ['left', 'Left Border'],
  ['right', 'Right Border'],
  ['none', 'No Border'],
  ['all', 'All Borders'],
  ['outside', 'Outside Borders'],
  ['inside', 'Inside Borders'],
  ['insideH', 'Inside Horizontal Border'],
  ['insideV', 'Inside Vertical Border'],
];

/** Word's first shading colour, Blue, Accent 1, Lighter 80%; and black pen. */
const SHADING = 'accent1+80';
const PEN = 'text1';

/** Table Design, the tab Word shows while the cursor is in a table. */
export function TableDesignTab() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const theme = docAttrs(editor.doc).theme;
  const [shading, setShading] = useSwatch('table-shading', SHADING);
  const [pen, setPen] = useSwatch('table-pen', PEN);
  const [penStyle, setPenStyle] = useSwatch('table-pen-style', 'single');
  const [penWeight, setPenWeight] = useSwatch('table-pen-weight', '0.5');
  const [lastKind, setLastKind] = useSwatch('table-border-kind', 'all');
  const found = tableAt(editor);
  if (!found) return null;

  const look = found.node.attrs.look as TableLook;
  const style = String(found.node.attrs.style);
  const cell = cellAt(editor);
  const swatch = (color: string) => resolveColor(color, theme) ?? 'transparent';
  const penLine = {
    style: penStyle as BorderStyle,
    width: Number(penWeight),
    color: pen,
    space: 0,
  };
  const drawBorders = (kind: BorderKind) => {
    setLastKind(kind);
    run(applyBorders(kind, penLine));
  };
  const kindLabel = KINDS.find(([kind]) => kind === lastKind)?.[1] ?? 'All Borders';

  const styleMenu = (): MenuEntry[] =>
    PEN_STYLES.map(([value, label]) => ({
      label,
      checked: penStyle === value,
      onSelect: () => setPenStyle(value),
    }));
  const weightMenu = (): MenuEntry[] =>
    LINE_WEIGHTS.map((width) => ({
      label: weightLabel(width),
      checked: Number(penWeight) === width,
      onSelect: () => setPenWeight(String(width)),
    }));
  const borderMenu = (): MenuEntry[] =>
    KINDS.flatMap(([kind, label]): MenuEntry[] => [
      ...(kind === 'none' || kind === 'insideH' ? [{ type: 'separator' as const }] : []),
      { label, onSelect: () => drawBorders(kind) },
    ]);

  return (
    <>
      <RibbonGroup label="Table Style Options">
        {[0, 2, 4].map((start) => (
          <Rows key={start}>
            {OPTIONS.slice(start, start + 2).map(([key, label]) => (
              <Row key={key}>
                <RibbonCheck
                  label={label}
                  checked={look[key]}
                  onChange={(checked) =>
                    run(setTableAttrs({ look: { ...look, [key]: checked } }))
                  }
                />
              </Row>
            ))}
          </Rows>
        ))}
      </RibbonGroup>
      <RibbonGroup label="Table Styles">
        <TableStyleGallery look={look} current={style} />
        <RibbonButton
          label="Shading"
          size="large"
          icon={<ColorIcon icon={<PaintBucket size={22} />} color={swatch(shading)} />}
          tip={`Colour the background behind the selected cells. (${colorLabel(shading)})`}
          split
          onClick={() => run(setCells({ background: shading }))}
          panel={(close) => (
            <ColorPalette
              theme={theme}
              value={(cell?.attrs.background as string | null) ?? undefined}
              none={{ label: 'No Color', value: 'none' }}
              onPick={(color) => {
                close();
                if (color !== 'none') setShading(color);
                run(setCells({ background: color === 'none' ? null : color }));
              }}
            />
          )}
        />
      </RibbonGroup>
      <RibbonGroup label="Borders">
        <Rows>
          <Row>
            <RibbonButton
              label={PEN_STYLES.find(([value]) => value === penStyle)?.[1] ?? 'Single line'}
              showLabel
              tip="Choose the style of line the Borders button draws."
              menu={styleMenu}
            />
          </Row>
          <Row>
            <RibbonButton
              label={weightLabel(Number(penWeight))}
              showLabel
              tip="Choose the width of line the Borders button draws."
              menu={weightMenu}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Pen Color"
              showLabel
              icon={<ColorIcon icon={<PenLine size={16} />} color={swatch(pen)} />}
              tip={`Choose the colour of line the Borders button draws. (${colorLabel(pen)})`}
              panel={(close) => (
                <ColorPalette
                  theme={theme}
                  value={pen}
                  onPick={(color) => {
                    close();
                    setPen(color);
                  }}
                />
              )}
            />
          </Row>
        </Rows>
        <RibbonButton
          label="Borders"
          size="large"
          icon={<Grid2x2 size={26} />}
          tip={`Draw borders on the selected cells. (${kindLabel})`}
          split
          onClick={() => drawBorders(lastKind as BorderKind)}
          menu={borderMenu}
        />
      </RibbonGroup>
    </>
  );
}
