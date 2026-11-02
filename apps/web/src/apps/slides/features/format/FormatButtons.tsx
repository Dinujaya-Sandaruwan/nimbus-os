/** Shape Fill, Outline and Shadow, for the Shape Format tab and Home. */
import { Blend, PaintBucket, PenLine, Sparkles } from 'lucide-react';

import { resolveColor } from '@/components/office/color';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import type { ShapeElement, SlideElement } from '../../shared/model/types';
import { usePalette, useSelected } from '../../shared/store/hooks';
import { useSlidesApi } from '../../shared/store/store';
import { firstShape, patchLine, setFill, setShadow } from '../../shared/store/style';

import { ARROWS, DASHES, SHADOWS, WEIGHTS } from './looks';

const lineOf = (element: SlideElement | undefined) =>
  element?.kind === 'shape' || element?.kind === 'picture' ? element.line : undefined;

function solidColor(fill: ShapeElement['fill']): string | undefined {
  return fill?.type === 'solid' ? fill.color : undefined;
}

export function ShapeFillButton({ size = 'small' }: { size?: 'small' | 'large' }) {
  const store = useSlidesApi();
  const palette = usePalette();
  const selected = useSelected();
  const shape = firstShape(selected);
  const color = solidColor(shape?.fill);
  const canFill = !!shape || selected.some((each) => each.kind === 'table');
  return (
    <RibbonButton
      label="Shape Fill"
      showLabel
      size={size}
      icon={
        <ColorIcon
          icon={<PaintBucket size={size === 'large' ? 24 : 16} />}
          color={(color && resolveColor(color, palette)) ?? 'transparent'}
        />
      }
      disabled={!canFill}
      panel={(close) => (
        <ColorPalette
          theme={palette}
          value={color}
          none={{ label: 'No Fill', value: 'none' }}
          onPick={(picked) => {
            close();
            setFill(store, picked === 'none' ? { type: 'none' } : { type: 'solid', color: picked });
          }}
        />
      )}
    />
  );
}

export function ShapeOutlineButton({ size = 'small' }: { size?: 'small' | 'large' }) {
  const store = useSlidesApi();
  const palette = usePalette();
  const selected = useSelected();
  const line = lineOf(firstShape(selected) ?? selected[0]);
  const color = line?.fill?.type === 'solid' ? line.fill.color : undefined;
  const can = !!firstShape(selected) || selected.some((each) => each.kind === 'picture');
  const isLine = firstShape(selected)?.connector === true;
  const weight = (value: number): MenuEntry => ({
    label: `${value} pt`,
    checked: line?.width === value,
    onSelect: () => patchLine(store, { width: value }),
  });
  return (
    <>
      <RibbonButton
        label="Shape Outline"
        showLabel
        size={size}
        icon={
          <ColorIcon
            icon={<PenLine size={size === 'large' ? 24 : 16} />}
            color={(color && resolveColor(color, palette)) ?? 'transparent'}
          />
        }
        disabled={!can}
        panel={(close) => (
          <ColorPalette
            theme={palette}
            value={color}
            none={{ label: 'No Outline', value: 'none' }}
            onPick={(picked) => {
              close();
              patchLine(store, {
                fill: picked === 'none' ? { type: 'none' } : { type: 'solid', color: picked },
              });
            }}
          />
        )}
      />
      <RibbonButton
        label="Weight and Dashes"
        showLabel
        icon={<Blend size={16} />}
        disabled={!can}
        tip="Choose how thick the outline is, how it's dashed and how its ends look."
        menu={() => {
          const entries: MenuEntry[] = [
            { label: 'Weight', submenu: WEIGHTS.map(weight) },
            {
              label: 'Dashes',
              submenu: DASHES.map(([value, label]): MenuEntry => ({
                label,
                checked: (line?.dash ?? 'solid') === value,
                onSelect: () => patchLine(store, { dash: value }),
              })),
            },
          ];
          if (isLine) {
            const arrows = (end: 'head' | 'tail') =>
              ARROWS.map(([value, label]): MenuEntry => ({
                label,
                checked: (line?.[end] ?? 'none') === value,
                onSelect: () => patchLine(store, { [end]: value }),
              }));
            entries.push(
              { label: 'Start Arrow', submenu: arrows('head') },
              { label: 'End Arrow', submenu: arrows('tail') },
            );
          }
          return entries;
        }}
      />
    </>
  );
}

export function ShapeEffectsButton({ size = 'small' }: { size?: 'small' | 'large' }) {
  const store = useSlidesApi();
  const selected = useSelected();
  const can = !!firstShape(selected) || selected.some((each) => each.kind === 'picture');
  return (
    <RibbonButton
      label="Shadow"
      showLabel
      size={size}
      icon={<Sparkles size={size === 'large' ? 24 : 16} />}
      disabled={!can}
      menu={() =>
        SHADOWS.map(({ label, shadow }): MenuEntry => ({
          label,
          onSelect: () => setShadow(store, shadow),
        }))
      }
    />
  );
}
