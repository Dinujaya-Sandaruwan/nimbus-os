/** Home's Font group. */
import {
  AArrowDown,
  AArrowUp,
  Baseline,
  Bold,
  Highlighter,
  Italic,
  RemoveFormatting,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
} from 'lucide-react';
import { useState } from 'react';

import { resolveColor } from '@/components/office/color';
import { ColorIcon, ColorPalette, HighlightPalette } from '@/components/office/ColorPalette';
import { ComboBox, type ComboSection } from '@/components/office/ComboBox';
import { RibbonButton } from '@/components/office/RibbonButton';
import { Row, RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { SIZE_STEPS } from '../../shared/editor/commands';
import { masterOf, fontName } from '../../shared/model/resolve';
import { FONT_LIST, fontStack } from '../../shared/render/fonts';
import { usePalette } from '../../shared/store/hooks';
import { applyText } from '../../shared/store/ops';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';

import { useTextFormat } from './useTextFormat';

export function FontGroup() {
  const store = useSlidesApi();
  const format = useTextFormat();
  const palette = usePalette();
  const master = useSlides((state) => masterOf(state.deck, currentSurface(state)));
  const [pen, setPen] = useState('#c00000');
  const [marker, setMarker] = useState('#ffff00');
  const none = format === null;
  const size = format?.size ?? 18;
  const scaledSize = Math.round(size * 10) / 10;

  const refocus = () => {
    store.getState().editor?.focus();
  };

  const run = (props: Parameters<typeof applyText>[1] & { kind: 'run' }, label: string) =>
    applyText(store, props, label);
  const setFont = (name: string) => {
    if (!none && name.trim()) run({ kind: 'run', props: { font: name.trim() } }, 'Font');
  };
  const setSize = (text: string) => {
    const value = Number.parseFloat(text);
    if (!none && Number.isFinite(value) && value >= 1 && value <= 4000)
      run({ kind: 'run', props: { size: value } }, 'Font Size');
  };

  const fontSections = (): ComboSection[] => [
    {
      title: 'Theme Fonts',
      options: [
        {
          value: '+mj-lt',
          text: master.theme.fonts.major,
          hint: '(Headings)',
          style: { fontFamily: fontStack(master.theme.fonts.major) },
        },
        {
          value: '+mn-lt',
          text: master.theme.fonts.minor,
          hint: '(Body)',
          style: { fontFamily: fontStack(master.theme.fonts.minor) },
        },
      ],
    },
    {
      title: 'All Fonts',
      options: FONT_LIST.map((name) => ({
        value: name,
        text: name,
        style: { fontFamily: fontStack(name) },
        selected: fontName(format?.font, master) === name,
      })),
    },
  ];
  const sizeSections = (): ComboSection[] => [
    {
      options: SIZE_STEPS.map((step) => ({
        value: String(step),
        text: String(step),
        selected: step === scaledSize,
      })),
    },
  ];

  return (
    <RibbonGroup label="Font">
      <Rows>
        <Row>
          <ComboBox
            label="Font"
            value={none ? '' : fontName(format.font, master)}
            width={132}
            tip="Pick a new font for the text."
            sections={fontSections}
            onPick={setFont}
            onCommit={setFont}
            onDone={refocus}
          />
          <ComboBox
            label="Font Size"
            value={none ? '' : String(scaledSize)}
            width={48}
            tip="Change the size of the text."
            sections={sizeSections}
            onPick={setSize}
            onCommit={setSize}
            onDone={refocus}
          />
          <RibbonButton
            label="Increase Font Size"
            icon={<AArrowUp size={16} />}
            keys="Mod-Shift-."
            disabled={none}
            onClick={() => applyText(store, { kind: 'grow', delta: 1 }, 'Font Size')}
          />
          <RibbonButton
            label="Decrease Font Size"
            icon={<AArrowDown size={16} />}
            keys="Mod-Shift-,"
            disabled={none}
            onClick={() => applyText(store, { kind: 'grow', delta: -1 }, 'Font Size')}
          />
          <RibbonButton
            label="Clear All Formatting"
            icon={<RemoveFormatting size={16} />}
            tip="Take the text back to its plain look."
            disabled={none}
            onClick={() =>
              run(
                {
                  kind: 'run',
                  props: {
                    font: undefined,
                    size: undefined,
                    bold: undefined,
                    italic: undefined,
                    underline: undefined,
                    strike: undefined,
                    color: undefined,
                    highlight: undefined,
                    baseline: undefined,
                  },
                },
                'Clear Formatting',
              )
            }
          />
        </Row>
        <Row>
          <RibbonButton
            label="Bold"
            icon={<Bold size={16} />}
            keys="Mod-b"
            pressed={format?.bold === true}
            disabled={none}
            onClick={() => run({ kind: 'run', props: { bold: !format?.bold } }, 'Bold')}
          />
          <RibbonButton
            label="Italic"
            icon={<Italic size={16} />}
            keys="Mod-i"
            pressed={format?.italic === true}
            disabled={none}
            onClick={() => run({ kind: 'run', props: { italic: !format?.italic } }, 'Italic')}
          />
          <RibbonButton
            label="Underline"
            icon={<Underline size={16} />}
            keys="Mod-u"
            pressed={format?.underline === true}
            disabled={none}
            onClick={() =>
              run({ kind: 'run', props: { underline: !format?.underline } }, 'Underline')
            }
          />
          <RibbonButton
            label="Strikethrough"
            icon={<Strikethrough size={16} />}
            pressed={format?.strike === true}
            disabled={none}
            onClick={() =>
              run({ kind: 'run', props: { strike: !format?.strike } }, 'Strikethrough')
            }
          />
          <RibbonButton
            label="Superscript"
            icon={<Superscript size={16} />}
            pressed={(format?.baseline ?? 0) > 0}
            disabled={none}
            onClick={() =>
              run(
                {
                  kind: 'run',
                  props: { baseline: (format?.baseline ?? 0) > 0 ? undefined : 30 },
                },
                'Superscript',
              )
            }
          />
          <RibbonButton
            label="Subscript"
            icon={<Subscript size={16} />}
            pressed={(format?.baseline ?? 0) < 0}
            disabled={none}
            onClick={() =>
              run(
                {
                  kind: 'run',
                  props: { baseline: (format?.baseline ?? 0) < 0 ? undefined : -25 },
                },
                'Subscript',
              )
            }
          />
          <RibbonButton
            label="Text Highlight Color"
            icon={<ColorIcon icon={<Highlighter size={16} />} color={marker} />}
            split
            disabled={none}
            onClick={() => run({ kind: 'run', props: { highlight: marker } }, 'Highlight')}
            panel={(close) => (
              <HighlightPalette
                value={format?.highlight}
                onPick={(color) => {
                  close();
                  if (color) setMarker(color);
                  run({ kind: 'run', props: { highlight: color ?? undefined } }, 'Highlight');
                }}
              />
            )}
          />
          <RibbonButton
            label="Font Color"
            icon={
              <ColorIcon
                icon={<Baseline size={16} />}
                color={resolveColor(pen, palette) ?? '#c00000'}
              />
            }
            split
            disabled={none}
            onClick={() => run({ kind: 'run', props: { color: pen } }, 'Font Color')}
            panel={(close) => (
              <ColorPalette
                theme={palette}
                value={format?.color}
                none={{ label: 'Automatic', value: 'auto' }}
                onPick={(color) => {
                  close();
                  const picked = color === 'auto' ? undefined : color;
                  if (picked) setPen(picked);
                  run({ kind: 'run', props: { color: picked } }, 'Font Color');
                }}
              />
            )}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
