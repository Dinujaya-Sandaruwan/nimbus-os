/**
 * Options for the tools that paint: brushes, retouching, toning, the
 * paint bucket and the gradient.
 */
import { GRADIENT_PRESETS, GRADIENT_SHAPES, type GradientStop } from '../../engine/gradient';
import { OptionCheck, OptionDivider, OptionNumber, OptionSelect } from './OptionControls';
import { BLEND_MODE_OPTIONS, TONE_RANGES } from './option-keys';
import { useSetting } from './use-setting';

type BrushKey = 'brush' | 'pencil' | 'eraser' | 'clone';

/** Size and hardness, which every brush-like tool has. */
function Tip({
  size,
  hardness,
  onChange,
  hard = false,
}: {
  size: number;
  hardness: number;
  onChange: (patch: { size?: number; hardness?: number }) => void;
  /** The tip is always hard, as with the pencil. */
  hard?: boolean;
}) {
  return (
    <>
      <OptionNumber
        label="Size"
        value={size}
        min={1}
        max={2500}
        unit="px"
        onChange={(v) => onChange({ size: v })}
      />
      {!hard && (
        <OptionNumber
          label="Hardness"
          value={hardness}
          min={0}
          max={1}
          percent
          onChange={(v) => onChange({ hardness: v })}
        />
      )}
    </>
  );
}

export function BrushOptions({ tool }: { tool: BrushKey }) {
  const [s, set] = useSetting(tool);
  const pencil = tool === 'pencil';
  return (
    <>
      <Tip size={s.size} hardness={s.hardness} hard={pencil} onChange={set} />
      <OptionDivider />
      {tool !== 'eraser' && (
        <OptionSelect
          label="Mode"
          value={s.mode}
          options={BLEND_MODE_OPTIONS}
          onChange={(mode) => set({ mode })}
        />
      )}
      <OptionNumber
        label="Opacity"
        value={s.opacity}
        min={0.01}
        max={1}
        percent
        onChange={(opacity) => set({ opacity })}
      />
      {!pencil && (
        <OptionNumber
          label="Flow"
          value={s.flow}
          min={0.01}
          max={1}
          percent
          onChange={(flow) => set({ flow })}
        />
      )}
      <OptionNumber
        label="Smoothing"
        value={s.smoothing}
        min={0}
        max={1}
        percent
        onChange={(smoothing) => set({ smoothing })}
      />
      <OptionCheck
        label="Pressure for size"
        checked={s.pressure}
        onChange={(pressure) => set({ pressure })}
      />
      {tool === 'clone' && <CloneOptions />}
    </>
  );
}

function CloneOptions() {
  const [s, set] = useSetting('clone');
  return (
    <>
      <OptionDivider />
      <OptionCheck label="Aligned" checked={s.aligned} onChange={(aligned) => set({ aligned })} />
      <OptionCheck
        label="Sample all layers"
        checked={s.sampleAll}
        onChange={(sampleAll) => set({ sampleAll })}
      />
    </>
  );
}

export function HealOptions() {
  const [s, set] = useSetting('heal');
  return <Tip size={s.size} hardness={s.hardness} onChange={set} />;
}

export function RetouchOptions() {
  const [s, set] = useSetting('retouch');
  return (
    <>
      <Tip size={s.size} hardness={s.hardness} onChange={set} />
      <OptionDivider />
      <OptionNumber
        label="Strength"
        value={s.strength}
        min={0.01}
        max={1}
        percent
        onChange={(strength) => set({ strength })}
      />
      <OptionCheck
        label="Sample all layers"
        checked={s.sampleAll}
        onChange={(sampleAll) => set({ sampleAll })}
      />
    </>
  );
}

export function ToneOptions() {
  const [s, set] = useSetting('tone');
  return (
    <>
      <Tip size={s.size} hardness={s.hardness} onChange={set} />
      <OptionDivider />
      <OptionSelect
        label="Range"
        value={s.range}
        options={TONE_RANGES}
        onChange={(range) => set({ range })}
      />
      <OptionNumber
        label="Exposure"
        value={s.exposure}
        min={0.01}
        max={1}
        percent
        onChange={(exposure) => set({ exposure })}
      />
    </>
  );
}

export function SpongeOptions() {
  const [s, set] = useSetting('sponge');
  return (
    <>
      <Tip size={s.size} hardness={s.hardness} onChange={set} />
      <OptionDivider />
      <OptionSelect
        label="Mode"
        value={s.saturate ? 'saturate' : 'desaturate'}
        options={[
          { value: 'desaturate', label: 'Desaturate' },
          { value: 'saturate', label: 'Saturate' },
        ]}
        onChange={(mode) => set({ saturate: mode === 'saturate' })}
      />
      <OptionNumber
        label="Flow"
        value={s.flow}
        min={0.01}
        max={1}
        percent
        onChange={(flow) => set({ flow })}
      />
    </>
  );
}

export function BucketOptions() {
  const [s, set] = useSetting('bucket');
  return (
    <>
      <OptionSelect
        label="Mode"
        value={s.mode}
        options={BLEND_MODE_OPTIONS}
        onChange={(mode) => set({ mode })}
      />
      <OptionNumber
        label="Opacity"
        value={s.opacity}
        min={0.01}
        max={1}
        percent
        onChange={(opacity) => set({ opacity })}
      />
      <OptionNumber
        label="Tolerance"
        value={s.tolerance}
        min={0}
        max={255}
        onChange={(tolerance) => set({ tolerance })}
      />
      <OptionDivider />
      <OptionCheck
        label="Contiguous"
        checked={s.contiguous}
        onChange={(contiguous) => set({ contiguous })}
      />
      <OptionCheck
        label="All layers"
        checked={s.sampleAll}
        onChange={(sampleAll) => set({ sampleAll })}
      />
    </>
  );
}

const FG_BG = 'foreground';
const CUSTOM = 'custom';

/** Which entry of the gradient picker `stops` is. */
function gradientChoice(stops: GradientStop[] | null): string {
  if (!stops) return FG_BG;
  const key = JSON.stringify(stops);
  return GRADIENT_PRESETS.find((preset) => JSON.stringify(preset.stops) === key)?.name ?? CUSTOM;
}

export function GradientOptions() {
  const [s, set] = useSetting('gradient');
  const choice = gradientChoice(s.stops);
  return (
    <>
      <OptionSelect
        label="Gradient"
        value={choice}
        options={[
          { value: FG_BG, label: 'Foreground to Background' },
          ...GRADIENT_PRESETS.map(({ name }) => ({ value: name, label: name })),
          ...(choice === CUSTOM ? [{ value: CUSTOM, label: 'Custom' }] : []),
        ]}
        onChange={(value) => {
          if (value === CUSTOM) return;
          set({ stops: GRADIENT_PRESETS.find((p) => p.name === value)?.stops ?? null });
        }}
      />
      <OptionSelect
        label="Style"
        value={s.shape}
        options={GRADIENT_SHAPES.map(({ id, label }) => ({ value: id, label }))}
        onChange={(shape) => set({ shape })}
      />
      <OptionDivider />
      <OptionSelect
        label="Mode"
        value={s.mode}
        options={BLEND_MODE_OPTIONS}
        onChange={(mode) => set({ mode })}
      />
      <OptionNumber
        label="Opacity"
        value={s.opacity}
        min={0.01}
        max={1}
        percent
        onChange={(opacity) => set({ opacity })}
      />
      <OptionCheck label="Reverse" checked={s.reverse} onChange={(reverse) => set({ reverse })} />
      <OptionCheck label="Dither" checked={s.dither} onChange={(dither) => set({ dither })} />
    </>
  );
}
