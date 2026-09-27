/**
 * The settings of each adjustment, shared by Image › Adjustments and the
 * Properties of adjustment layers.
 */
import { useState } from 'react';

import {
  SELECTIVE_RANGES,
  type Adjustment,
  type Channel,
  type SelectiveRange,
} from '../../engine/adjustments';
import { twoColorStops } from '../../engine/gradient';
import type { Histogram } from '../../engine/histogram';
import { CurvesEditor } from './CurvesEditor';
import { CheckField, ChoiceField, ColorField, NumberField, Section } from './fields';
import { HistogramView } from './HistogramView';

type Of<K extends Adjustment['kind']> = Extract<Adjustment, { kind: K }>;

interface EditorProps<A extends Adjustment> {
  value: A;
  onChange: (value: A) => void;
  histogram: Histogram | null;
}

const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'rgb', label: 'RGB' },
  { value: 'r', label: 'Red' },
  { value: 'g', label: 'Green' },
  { value: 'b', label: 'Blue' },
];

function Levels({ value, onChange, histogram }: EditorProps<Of<'levels'>>) {
  const [channel, setChannel] = useState<Channel>('rgb');
  const levels = value.channels[channel];
  const set = (patch: Partial<typeof levels>) =>
    onChange({ ...value, channels: { ...value.channels, [channel]: { ...levels, ...patch } } });
  const counts = histogram ? (channel === 'rgb' ? histogram.luminosity : histogram[channel]) : null;
  return (
    <>
      <ChoiceField label="Channel" value={channel} options={CHANNELS} onChange={setChannel} />
      {counts && (
        <HistogramView
          counts={counts}
          markers={[levels.inputBlack, levels.inputWhite]}
          color={channel === 'rgb' ? null : channel}
        />
      )}
      <Section title="Input Levels">
        <NumberField
          label="Shadows"
          value={levels.inputBlack}
          min={0}
          max={levels.inputWhite - 2}
          onChange={(inputBlack) => set({ inputBlack })}
        />
        <NumberField
          label="Midtones"
          value={levels.gamma}
          min={0.1}
          max={9.99}
          step={0.01}
          onChange={(gamma) => set({ gamma })}
        />
        <NumberField
          label="Highlights"
          value={levels.inputWhite}
          min={levels.inputBlack + 2}
          max={255}
          onChange={(inputWhite) => set({ inputWhite })}
        />
      </Section>
      <Section title="Output Levels">
        <NumberField
          label="Shadows"
          value={levels.outputBlack}
          min={0}
          max={255}
          onChange={(outputBlack) => set({ outputBlack })}
        />
        <NumberField
          label="Highlights"
          value={levels.outputWhite}
          min={0}
          max={255}
          onChange={(outputWhite) => set({ outputWhite })}
        />
      </Section>
    </>
  );
}

function Curves({ value, onChange, histogram }: EditorProps<Of<'curves'>>) {
  const [channel, setChannel] = useState<Channel>('rgb');
  const counts = histogram ? (channel === 'rgb' ? histogram.luminosity : histogram[channel]) : null;
  return (
    <>
      <ChoiceField label="Channel" value={channel} options={CHANNELS} onChange={setChannel} />
      <CurvesEditor
        points={value.channels[channel]}
        counts={counts}
        color={channel === 'rgb' ? null : channel}
        onChange={(points) =>
          onChange({ ...value, channels: { ...value.channels, [channel]: points } })
        }
      />
    </>
  );
}

const TONES = [
  { value: 'shadows', label: 'Shadows' },
  { value: 'midtones', label: 'Midtones' },
  { value: 'highlights', label: 'Highlights' },
] as const;

function ColorBalance({ value, onChange }: EditorProps<Of<'color-balance'>>) {
  const [tone, setTone] = useState<(typeof TONES)[number]['value']>('midtones');
  const shifts = value[tone];
  const set = (index: number, v: number) => {
    const next: [number, number, number] = [...shifts];
    next[index] = v;
    onChange({ ...value, [tone]: next });
  };
  const labels = ['Cyan – Red', 'Magenta – Green', 'Yellow – Blue'];
  return (
    <>
      <ChoiceField label="Tone" value={tone} options={TONES} onChange={setTone} />
      {labels.map((label, i) => (
        <NumberField
          key={label}
          label={label}
          value={shifts[i] ?? 0}
          min={-100}
          max={100}
          onChange={(v) => set(i, v)}
        />
      ))}
      <CheckField
        label="Preserve Luminosity"
        checked={value.preserveLuminosity}
        onChange={(preserveLuminosity) => onChange({ ...value, preserveLuminosity })}
      />
    </>
  );
}

const BW_COLORS = ['reds', 'yellows', 'greens', 'cyans', 'blues', 'magentas'] as const;

function BlackWhite({ value, onChange }: EditorProps<Of<'black-white'>>) {
  return (
    <>
      {BW_COLORS.map((key) => (
        <NumberField
          key={key}
          label={key.charAt(0).toUpperCase() + key.slice(1)}
          value={value[key]}
          min={-200}
          max={300}
          unit="%"
          onChange={(v) => onChange({ ...value, [key]: v })}
        />
      ))}
      <CheckField
        label="Tint"
        checked={value.tint}
        onChange={(tint) => onChange({ ...value, tint })}
      />
      {value.tint && (
        <>
          <NumberField
            label="Hue"
            value={value.tintHue}
            min={0}
            max={360}
            unit="°"
            onChange={(tintHue) => onChange({ ...value, tintHue })}
          />
          <NumberField
            label="Saturation"
            value={value.tintSaturation}
            min={0}
            max={100}
            unit="%"
            onChange={(tintSaturation) => onChange({ ...value, tintSaturation })}
          />
        </>
      )}
    </>
  );
}

const OUTPUTS = [
  { value: 'red', label: 'Red' },
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue' },
] as const;

function ChannelMixer({ value, onChange }: EditorProps<Of<'channel-mixer'>>) {
  const [output, setOutput] = useState<(typeof OUTPUTS)[number]['value']>('red');
  const row = value[output];
  const set = (index: number, v: number) => {
    const next: [number, number, number, number] = [...row];
    next[index] = v;
    // Monochrome mixes one grey, so every output channel gets the same row.
    if (value.monochrome) onChange({ ...value, red: next, green: next, blue: next });
    else onChange({ ...value, [output]: next });
  };
  return (
    <>
      <ChoiceField
        label="Output Channel"
        value={value.monochrome ? 'red' : output}
        options={value.monochrome ? [{ value: 'red', label: 'Gray' }] : OUTPUTS}
        onChange={setOutput}
      />
      {['Red', 'Green', 'Blue', 'Constant'].map((label, i) => (
        <NumberField
          key={label}
          label={label}
          value={row[i] ?? 0}
          min={-200}
          max={200}
          unit="%"
          onChange={(v) => set(i, v)}
        />
      ))}
      <CheckField
        label="Monochrome"
        checked={value.monochrome}
        onChange={(monochrome) => {
          if (!monochrome) onChange({ ...value, monochrome });
          else {
            const grey: [number, number, number, number] = [40, 40, 20, 0];
            onChange({ ...value, monochrome, red: grey, green: grey, blue: grey });
          }
        }}
      />
    </>
  );
}

const RANGE_OPTIONS = SELECTIVE_RANGES.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}));

function SelectiveColor({ value, onChange }: EditorProps<Of<'selective-color'>>) {
  const [range, setRange] = useState<SelectiveRange>('reds');
  const row = value.ranges[range];
  const set = (index: number, v: number) => {
    const next: [number, number, number, number] = [...row];
    next[index] = v;
    onChange({ ...value, ranges: { ...value.ranges, [range]: next } });
  };
  return (
    <>
      <ChoiceField label="Colors" value={range} options={RANGE_OPTIONS} onChange={setRange} />
      {['Cyan', 'Magenta', 'Yellow', 'Black'].map((label, i) => (
        <NumberField
          key={label}
          label={label}
          value={row[i] ?? 0}
          min={-100}
          max={100}
          unit="%"
          onChange={(v) => set(i, v)}
        />
      ))}
      <ChoiceField
        label="Method"
        value={value.relative ? 'relative' : 'absolute'}
        options={[
          { value: 'relative', label: 'Relative' },
          { value: 'absolute', label: 'Absolute' },
        ]}
        onChange={(method) => onChange({ ...value, relative: method === 'relative' })}
      />
    </>
  );
}

function GradientMap({ value, onChange }: EditorProps<Of<'gradient-map'>>) {
  const first = value.stops[0]?.color ?? { r: 0, g: 0, b: 0 };
  const last = value.stops[value.stops.length - 1]?.color ?? { r: 255, g: 255, b: 255 };
  return (
    <>
      <ColorField
        label="Shadows"
        value={first}
        onChange={(color) => onChange({ ...value, stops: twoColorStops(color, last) })}
      />
      <ColorField
        label="Highlights"
        value={last}
        onChange={(color) => onChange({ ...value, stops: twoColorStops(first, color) })}
      />
      <CheckField
        label="Reverse"
        checked={value.reverse}
        onChange={(reverse) => onChange({ ...value, reverse })}
      />
    </>
  );
}

/** Settings for any adjustment. */
export function AdjustmentEditor({ value, onChange, histogram }: EditorProps<Adjustment>) {
  const change = onChange;
  switch (value.kind) {
    case 'brightness-contrast':
      return (
        <>
          <NumberField
            label="Brightness"
            value={value.brightness}
            min={-150}
            max={150}
            onChange={(brightness) => change({ ...value, brightness })}
          />
          <NumberField
            label="Contrast"
            value={value.contrast}
            min={-50}
            max={100}
            onChange={(contrast) => change({ ...value, contrast })}
          />
        </>
      );
    case 'levels':
      return <Levels value={value} onChange={change} histogram={histogram} />;
    case 'curves':
      return <Curves value={value} onChange={change} histogram={histogram} />;
    case 'exposure':
      return (
        <>
          <NumberField
            label="Exposure"
            value={value.exposure}
            min={-20}
            max={20}
            step={0.01}
            onChange={(exposure) => change({ ...value, exposure })}
          />
          <NumberField
            label="Offset"
            value={value.offset}
            min={-0.5}
            max={0.5}
            step={0.001}
            onChange={(offset) => change({ ...value, offset })}
          />
          <NumberField
            label="Gamma Correction"
            value={value.gamma}
            min={0.01}
            max={9.99}
            step={0.01}
            onChange={(gamma) => change({ ...value, gamma })}
          />
        </>
      );
    case 'vibrance':
      return (
        <>
          <NumberField
            label="Vibrance"
            value={value.vibrance}
            min={-100}
            max={100}
            onChange={(vibrance) => change({ ...value, vibrance })}
          />
          <NumberField
            label="Saturation"
            value={value.saturation}
            min={-100}
            max={100}
            onChange={(saturation) => change({ ...value, saturation })}
          />
        </>
      );
    case 'hue-saturation':
      return (
        <>
          <NumberField
            label="Hue"
            value={value.hue}
            min={value.colorize ? 0 : -180}
            max={value.colorize ? 360 : 180}
            unit="°"
            onChange={(hue) => change({ ...value, hue })}
          />
          <NumberField
            label="Saturation"
            value={value.saturation}
            min={value.colorize ? 0 : -100}
            max={100}
            onChange={(saturation) => change({ ...value, saturation })}
          />
          <NumberField
            label="Lightness"
            value={value.lightness}
            min={-100}
            max={100}
            onChange={(lightness) => change({ ...value, lightness })}
          />
          <CheckField
            label="Colorize"
            checked={value.colorize}
            onChange={(colorize) =>
              change(
                colorize
                  ? { ...value, colorize, hue: 0, saturation: 25 }
                  : { ...value, colorize, hue: 0, saturation: 0 },
              )
            }
          />
        </>
      );
    case 'color-balance':
      return <ColorBalance value={value} onChange={change} histogram={histogram} />;
    case 'black-white':
      return <BlackWhite value={value} onChange={change} histogram={histogram} />;
    case 'photo-filter':
      return (
        <>
          <ColorField
            label="Color"
            value={value.color}
            onChange={(color) => change({ ...value, color })}
          />
          <NumberField
            label="Density"
            value={value.density}
            min={1}
            max={100}
            unit="%"
            onChange={(density) => change({ ...value, density })}
          />
          <CheckField
            label="Preserve Luminosity"
            checked={value.preserveLuminosity}
            onChange={(preserveLuminosity) => change({ ...value, preserveLuminosity })}
          />
        </>
      );
    case 'channel-mixer':
      return <ChannelMixer value={value} onChange={change} histogram={histogram} />;
    case 'posterize':
      return (
        <NumberField
          label="Levels"
          value={value.levels}
          min={2}
          max={255}
          onChange={(levels) => change({ ...value, levels })}
        />
      );
    case 'threshold':
      return (
        <>
          {histogram && (
            <HistogramView counts={histogram.luminosity} markers={[value.level]} color={null} />
          )}
          <NumberField
            label="Threshold Level"
            value={value.level}
            min={1}
            max={255}
            onChange={(level) => change({ ...value, level })}
          />
        </>
      );
    case 'gradient-map':
      return <GradientMap value={value} onChange={change} histogram={histogram} />;
    case 'selective-color':
      return <SelectiveColor value={value} onChange={change} histogram={histogram} />;
    case 'invert':
    case 'desaturate':
      return null;
  }
}
