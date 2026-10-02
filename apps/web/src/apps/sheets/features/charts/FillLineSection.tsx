import type { ColorTheme } from '@/components/office/color';
import { ColorField, Radio, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import type { ChartFill, ChartLine, LineDash, ShapeFormat } from '../../shared/model/charts';
import { percent, POINTS } from './paneFields';
import { PaneSection } from './PaneSection';

const DASHES: readonly (readonly [LineDash, string])[] = [
  ['solid', 'Solid'],
  ['roundDot', 'Round Dot'],
  ['squareDot', 'Square Dot'],
  ['dash', 'Dash'],
  ['dashDot', 'Dash Dot'],
  ['longDash', 'Long Dash'],
];

const AUTOMATIC = { label: 'Automatic', value: 'auto' };

interface Props {
  format: ShapeFormat;
  /** A line alone (axes, gridlines, line series), titled Line rather than Border. */
  lineOnly: boolean;
  /** The colours Automatic stands for, which Solid starts from. */
  autoFill: string;
  autoLine: string;
  theme: ColorTheme;
  onChange: (format: ShapeFormat) => void;
}

/**
 * The Format pane's Fill & Line: No fill, Solid fill or Automatic with
 * colour and transparency, and the border (or line) with its colour,
 * transparency, width and dash type.
 */
export function FillLineSection({ format, lineOnly, autoFill, autoLine, theme, onChange }: Props) {
  const fill = format.fill;
  const line = format.line;
  const setFill = (next: ChartFill | undefined) => {
    const { fill: _old, ...rest } = format;
    onChange(next ? { ...rest, fill: next } : rest);
  };
  const setLine = (next: ChartLine | undefined) => {
    const { line: _old, ...rest } = format;
    onChange(next && Object.keys(next).length ? { ...rest, line: next } : rest);
  };
  const solidLine = line !== undefined && !line.none;
  const lineName = lineOnly ? 'Line' : 'Border';

  return (
    <>
      {!lineOnly && (
        <PaneSection title="Fill">
          <Radio
            label="No fill"
            name="fill"
            checked={fill?.type === 'none'}
            onChange={() => setFill({ type: 'none' })}
          />
          <Radio
            label="Solid fill"
            name="fill"
            checked={fill?.type === 'solid'}
            onChange={() => setFill({ type: 'solid', color: autoFill })}
          />
          <Radio
            label="Automatic"
            name="fill"
            checked={fill === undefined}
            onChange={() => setFill(undefined)}
          />
          {fill?.type === 'solid' && (
            <>
              <ColorField
                label="Color"
                value={fill.color}
                theme={theme}
                none={AUTOMATIC}
                onChange={(color) =>
                  color === AUTOMATIC.value ? setFill(undefined) : setFill({ ...fill, color })
                }
              />
              <SpinField
                label="Transparency"
                value={fill.transparency ?? 0}
                {...percent(0, 100)}
                onChange={(transparency) => setFill({ ...fill, transparency })}
              />
            </>
          )}
        </PaneSection>
      )}
      <PaneSection title={lineName}>
        <Radio
          label="No line"
          name="line"
          checked={line?.none === true}
          onChange={() => setLine({ none: true })}
        />
        <Radio
          label="Solid line"
          name="line"
          checked={solidLine}
          onChange={() => setLine({ color: autoLine, width: 0.75 })}
        />
        <Radio
          label="Automatic"
          name="line"
          checked={line === undefined}
          onChange={() => setLine(undefined)}
        />
        {solidLine && (
          <>
            <ColorField
              label="Color"
              value={line.color ?? autoLine}
              theme={theme}
              none={AUTOMATIC}
              onChange={(color) =>
                setLine(
                  color === AUTOMATIC.value ? { ...line, color: undefined } : { ...line, color },
                )
              }
            />
            <SpinField
              label="Transparency"
              value={line.transparency ?? 0}
              {...percent(0, 100)}
              onChange={(transparency) => setLine({ ...line, transparency })}
            />
            <SpinField
              label="Width"
              value={line.width ?? 0.75}
              {...POINTS}
              onChange={(width) => setLine({ ...line, width })}
            />
            <Select
              label="Dash type"
              value={line.dash ?? 'solid'}
              options={DASHES}
              onChange={(dash) => setLine({ ...line, dash: dash as LineDash })}
            />
          </>
        )}
      </PaneSection>
    </>
  );
}
