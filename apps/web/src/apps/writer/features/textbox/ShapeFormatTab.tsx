import { MoveHorizontal, MoveVertical, PaintBucket, PenLine, TextWrap } from 'lucide-react';
import { useState } from 'react';

import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, activeView, useSwatch, useWriter } from '../../shared/editor/store';
import type { BoxAttrs } from '../../shared/model/box';
import { colorLabel, resolveColor } from '../../shared/model/color';
import { docAttrs } from '../../shared/model/document';
import {
  defaultUnit,
  formatLength,
  LENGTH_STEP,
  parseLength,
  PX_PER_PT,
} from '../../shared/model/units';
import { ColorIcon, ColorPalette } from '../../shared/ui/ColorPalette';
import { RibbonButton } from '../../shared/ui/RibbonButton';
import { RibbonSpin } from '../../shared/ui/RibbonFields';
import { RibbonGroup, Row, Rows } from '../../shared/ui/RibbonGroup';

import { LINE_WEIGHTS, MAX_SIZE, setBoxAttrs, setBoxLine, setBoxSize, WRAPS } from './format';
import { MIN_SIZE } from './placeBox';
import { textBoxAt } from './textBox';

/** Word's first fill and outline colours: Blue, Accent 1, and Black, Text 1. */
const FILL = 'accent1';
const OUTLINE = 'text1';

/** A weight as Word lists it: ¾ pt, 1½ pt. */
function weightLabel(points: number): string {
  const whole = Math.floor(points);
  const part = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[points - whole] ?? '';
  return `${whole || ''}${part} pt`;
}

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
export function ShapeFormatTab() {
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
