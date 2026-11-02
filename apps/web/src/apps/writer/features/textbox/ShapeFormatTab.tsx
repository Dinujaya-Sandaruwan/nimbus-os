import { MoveHorizontal, MoveVertical, PaintBucket, PenLine, TextWrap } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, activeView, useSwatch, useWriter } from '../../shared/editor/store';
import type { BoxAttrs } from '../../shared/model/box';
import { docAttrs } from '../../shared/model/document';
import {
  defaultUnit,
  formatLength,
  LENGTH_STEP,
  LINE_WEIGHTS,
  parseLength,
  PX_PER_PT,
  weightLabel,
} from '../../shared/model/units';

import { MAX_SIZE, setBoxAttrs, setBoxLine, setBoxSize, WRAPS } from './format';
import { MIN_SIZE } from './placeBox';
import { textBoxAt } from './textBox';

/** Word's first fill and outline colours: Blue, Accent 1, and Black, Text 1. */
const FILL = 'accent1';
const OUTLINE = 'text1';

/** The box's height as drawn, in points, for one that grows with its text. */
function drawnHeight(state: Parameters<typeof activeView>[0]): number | null {
  const found = textBoxAt(activeEditor(state));
  const dom = found && activeView(state)?.nodeDOM(found.pos);
  return dom instanceof HTMLElement ? Math.round((dom.offsetHeight / PX_PER_PT) * 100) / 100 : null;
}

/**
 * Shape Format, the tab Word shows while a text box is selected or typed
 * in: its fill and outline, how the text wraps around it, and its size.
 */
export function ShapeFormatTab({ wordArt }: { wordArt?: ReactNode }) {
  const box = useWriter(
    (state) => textBoxAt(activeEditor(state))?.node.attrs as BoxAttrs | undefined,
  );
  const drawn = useWriter(drawnHeight);
  const theme = useWriter((state) => docAttrs(activeEditor(state).doc).theme);
  const run = useWriter((state) => state.run);
  const [fill, setFill] = useSwatch('shape-fill', FILL);
  const [outline, setOutline] = useSwatch('shape-outline', OUTLINE);
  const [unit] = useState(() => defaultUnit());
  if (!box) return null;

  const swatch = (color: string) => resolveColor(color, theme) ?? 'transparent';
  const length = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
    step: LENGTH_STEP[unit],
    min: MIN_SIZE,
    max: MAX_SIZE,
  };

  const weights = (): MenuEntry[] =>
    LINE_WEIGHTS.map((width) => ({
      label: weightLabel(width),
      checked: box.line?.width === width,
      onSelect: () => run(setBoxLine({ width })),
    }));
  const wraps = (): MenuEntry[] =>
    WRAPS.map(({ wrap, label }) => ({
      label,
      checked: box.wrap === wrap,
      onSelect: () => run(setBoxAttrs({ wrap })),
    }));

  return (
    <>
      <RibbonGroup label="Shape Styles">
        <Rows>
          <Row>
            <RibbonButton
              label="Shape Fill"
              showLabel
              icon={<ColorIcon icon={<PaintBucket size={16} />} color={swatch(fill)} />}
              tip={`Fill the selected shape with a solid color. (${colorLabel(fill)})`}
              split
              onClick={() => run(setBoxAttrs({ fill }))}
              panel={(close) => (
                <ColorPalette
                  theme={theme}
                  value={box.fill ?? undefined}
                  none={{ label: 'No Fill', value: 'none' }}
                  onPick={(color) => {
                    close();
                    if (color !== 'none') setFill(color);
                    run(setBoxAttrs({ fill: color === 'none' ? null : color }));
                  }}
                />
              )}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Shape Outline"
              showLabel
              icon={<ColorIcon icon={<PenLine size={16} />} color={swatch(outline)} />}
              tip={`Choose the color of the selected shape's outline. (${colorLabel(outline)})`}
              split
              onClick={() => run(setBoxLine({ color: outline }))}
              panel={(close) => (
                <ColorPalette
                  theme={theme}
                  value={box.line?.color ?? undefined}
                  none={{ label: 'No Outline', value: 'none' }}
                  onPick={(color) => {
                    close();
                    if (color !== 'none') setOutline(color);
                    run(setBoxLine(color === 'none' ? null : { color }));
                  }}
                />
              )}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Weight"
              showLabel
              tip="Choose the width of the selected shape's outline."
              menu={weights}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      {wordArt}
      <RibbonGroup label="Arrange">
        <RibbonButton
          label="Wrap Text"
          size="large"
          icon={<TextWrap size={26} />}
          tip="Choose how the text flows around the selected shape."
          menu={wraps}
        />
      </RibbonGroup>
      <RibbonGroup label="Size">
        <Rows>
          <RibbonSpin
            label="Height"
            icon={<MoveVertical size={15} />}
            value={box.height ?? drawn ?? MIN_SIZE}
            {...length}
            onChange={(height) => run(setBoxSize({ height }), false)}
          />
          <RibbonSpin
            label="Width"
            icon={<MoveHorizontal size={15} />}
            value={box.width}
            {...length}
            onChange={(width) => run(setBoxSize({ width }), false)}
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}
