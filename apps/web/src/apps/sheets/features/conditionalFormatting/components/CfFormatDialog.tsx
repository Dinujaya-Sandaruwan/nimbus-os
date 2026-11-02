import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, ColorField, ListPicker, Section, Select } from '@/components/office/DialogFields';
import type { OfficeTheme } from '@/components/office/theme';

import type { DiffFormat } from '../../../shared/model/conditionalFormat';
import type { BorderEdge, BorderStyle, FillPattern, Underline } from '../../../shared/model/styles';

import { FormatPreview } from './FormatPreview';
import { fromOfficeColor, toOfficeColor } from './officeColor';

type Tab = 'number' | 'font' | 'border' | 'fill';

const TABS = [
  { id: 'number', label: 'Number' },
  { id: 'font', label: 'Font' },
  { id: 'border', label: 'Border' },
  { id: 'fill', label: 'Fill' },
] as const;

const NUMBER_FORMATS = [
  'General',
  '0',
  '0.00',
  '#,##0',
  '#,##0.00',
  '0%',
  '0.00%',
  '0.00E+00',
  'm/d/yyyy',
  'd-mmm-yy',
  'h:mm AM/PM',
  '@',
];

const STYLES = ['Regular', 'Italic', 'Bold', 'Bold Italic'];

const UNDERLINES: readonly (readonly [Underline, string])[] = [
  ['none', 'None'],
  ['single', 'Single'],
  ['double', 'Double'],
  ['singleAccounting', 'Single Accounting'],
  ['doubleAccounting', 'Double Accounting'],
];

/** The line styles a conditional format's border may use: Excel offers only the thin ones. */
const LINES: readonly (readonly [BorderStyle, string])[] = [
  ['thin', 'Thin'],
  ['hair', 'Hair'],
  ['dotted', 'Dotted'],
  ['dashed', 'Dashed'],
  ['dashDot', 'Dash Dot'],
  ['dashDotDot', 'Dash Dot Dot'],
];

const PATTERNS: readonly (readonly [FillPattern, string])[] = [
  ['solid', 'Solid'],
  ['darkGray', '75% Gray'],
  ['mediumGray', '50% Gray'],
  ['lightGray', '25% Gray'],
  ['gray125', '12.5% Gray'],
  ['gray0625', '6.25% Gray'],
  ['darkHorizontal', 'Horizontal Stripe'],
  ['darkVertical', 'Vertical Stripe'],
  ['darkDown', 'Reverse Diagonal Stripe'],
  ['darkUp', 'Diagonal Stripe'],
  ['darkGrid', 'Diagonal Crosshatch'],
  ['darkTrellis', 'Thick Diagonal Crosshatch'],
  ['lightHorizontal', 'Thin Horizontal Stripe'],
  ['lightVertical', 'Thin Vertical Stripe'],
  ['lightDown', 'Thin Reverse Diagonal Stripe'],
  ['lightUp', 'Thin Diagonal Stripe'],
  ['lightGrid', 'Thin Horizontal Crosshatch'],
  ['lightTrellis', 'Thin Diagonal Crosshatch'],
];

const EDGES = [
  ['borderTop', 'Top'],
  ['borderBottom', 'Bottom'],
  ['borderLeft', 'Left'],
  ['borderRight', 'Right'],
] as const;

function styleName(format: DiffFormat): string {
  if (format.bold === undefined && format.italic === undefined) return '';
  return STYLES[(format.bold ? 2 : 0) + (format.italic ? 1 : 0)] ?? 'Regular';
}

/** Drops the keys left undefined, so an emptied format reads as no format. */
function tidy(format: DiffFormat): DiffFormat {
  return Object.fromEntries(Object.entries(format).filter(([, value]) => value !== undefined));
}

/**
 * Format Cells as conditional formatting opens it: number format, font
 * style, underline, colour and strikethrough, thin borders and fills.
 * What isn't set stays the cell's own; Clear unsets the open tab.
 */
export function CfFormatDialog({
  format: initial,
  theme,
  onOk,
  onCancel,
}: {
  format: DiffFormat | undefined;
  theme: OfficeTheme;
  onOk: (format: DiffFormat) => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<Tab>('font');
  const [format, setFormat] = useState<DiffFormat>(initial ?? {});
  const [line, setLine] = useState<BorderStyle>('thin');
  const [lineColor, setLineColor] = useState('#000000');
  const patch = (next: Partial<DiffFormat>) =>
    setFormat((current) => tidy({ ...current, ...next }));

  const clear = () => {
    if (tab === 'number') patch({ numFmt: undefined });
    else if (tab === 'font')
      patch({
        bold: undefined,
        italic: undefined,
        underline: undefined,
        strike: undefined,
        fontColor: undefined,
      });
    else if (tab === 'border')
      patch({
        borderTop: undefined,
        borderBottom: undefined,
        borderLeft: undefined,
        borderRight: undefined,
      });
    else patch({ fill: undefined });
  };

  const edgeFor = (): BorderEdge => ({
    style: line,
    color: fromOfficeColor(lineColor) ?? '#000000',
  });

  return (
    <Dialog
      title="Format Cells"
      tabs={TABS}
      tab={tab}
      onTab={(id) => setTab(id as Tab)}
      width={460}
      onOk={() => onOk(tidy(format))}
      onCancel={onCancel}
      extra={<DialogButton onClick={clear}>Clear</DialogButton>}
    >
      {tab === 'number' && (
        <ListPicker
          label="Type:"
          text={format.numFmt ?? ''}
          options={NUMBER_FORMATS.map((code) => ({ value: code, text: code }))}
          onText={(text) => patch({ numFmt: text === '' ? undefined : text })}
        />
      )}
      {tab === 'font' && (
        <>
          <ListPicker
            label="Font style:"
            text={styleName(format)}
            options={STYLES.map((style) => ({ value: style, text: style }))}
            onText={(text) => {
              const index = STYLES.findIndex(
                (style) => style.toLowerCase() === text.trim().toLowerCase(),
              );
              if (index >= 0) patch({ bold: index >= 2, italic: index % 2 === 1 });
            }}
          />
          <Select
            label="Underline:"
            value={format.underline ?? ''}
            options={UNDERLINES}
            onChange={(value) => patch({ underline: value as Underline })}
          />
          <ColorField
            label="Color:"
            value={toOfficeColor(format.fontColor) ?? 'auto'}
            theme={theme}
            none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
            onChange={(color) => patch({ fontColor: fromOfficeColor(color) })}
          />
          <Section title="Effects">
            <Check
              label="Strikethrough"
              checked={format.strike ?? false}
              onChange={(checked) => patch({ strike: checked })}
            />
          </Section>
        </>
      )}
      {tab === 'border' && (
        <>
          <Select
            label="Style:"
            value={line}
            options={LINES}
            onChange={(value) => setLine(value as BorderStyle)}
          />
          <ColorField
            label="Color:"
            value={lineColor}
            theme={theme}
            none={{ label: 'Automatic', value: '#000000' }}
            onChange={setLineColor}
          />
          <Section title="Presets">
            <div style={{ display: 'flex', gap: 8 }}>
              <DialogButton
                onClick={() =>
                  patch({
                    borderTop: undefined,
                    borderBottom: undefined,
                    borderLeft: undefined,
                    borderRight: undefined,
                  })
                }
              >
                None
              </DialogButton>
              <DialogButton
                onClick={() => {
                  const edge = edgeFor();
                  patch({
                    borderTop: edge,
                    borderBottom: edge,
                    borderLeft: edge,
                    borderRight: edge,
                  });
                }}
              >
                Outline
              </DialogButton>
            </div>
          </Section>
          <Section title="Border">
            {EDGES.map(([key, label]) => (
              <Check
                key={key}
                label={label}
                checked={format[key] !== undefined}
                onChange={(checked) => patch({ [key]: checked ? edgeFor() : undefined })}
              />
            ))}
          </Section>
        </>
      )}
      {tab === 'fill' && (
        <>
          <ColorField
            label="Background Color:"
            value={toOfficeColor(format.fill?.color) ?? 'none'}
            theme={theme}
            none={{ label: 'No Color', value: 'none' }}
            onChange={(color) => {
              const picked = fromOfficeColor(color);
              patch({
                fill:
                  picked === undefined
                    ? undefined
                    : { ...(format.fill ?? { pattern: 'solid' }), color: picked },
              });
            }}
          />
          <Select
            label="Pattern Style:"
            value={format.fill?.pattern ?? 'solid'}
            options={PATTERNS}
            disabled={!format.fill}
            onChange={(value) => {
              if (format.fill) patch({ fill: { ...format.fill, pattern: value as FillPattern } });
            }}
          />
          <ColorField
            label="Pattern Color:"
            value={toOfficeColor(format.fill?.patternColor) ?? 'auto'}
            theme={theme}
            disabled={!format.fill || format.fill.pattern === 'solid'}
            none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
            onChange={(color) => {
              if (format.fill)
                patch({ fill: { ...format.fill, patternColor: fromOfficeColor(color) } });
            }}
          />
        </>
      )}
      <Section title="Preview">
        <FormatPreview format={format} theme={theme} />
      </Section>
    </Dialog>
  );
}
