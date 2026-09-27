/**
 * The settings of each layer effect, for the Layer Style dialog.
 */
import { BLEND_MODE_GROUPS, type BlendMode } from '../../engine/blend';
import type { RGB } from '../../engine/color';
import type {
  BevelEffect,
  ColorOverlayEffect,
  EffectKey,
  GlowEffect,
  GradientOverlayEffect,
  LayerEffects,
  ShadowEffect,
  StrokeEffect,
} from '../../engine/effects';
import { GRADIENT_SHAPES, twoColorStops } from '../../engine/gradient';
import { CheckField, ChoiceField, ColorField, NumberField, Section } from './fields';

const MODES = BLEND_MODE_GROUPS.flat().map(({ mode, label }) => ({ value: mode, label }));
const SHAPES = GRADIENT_SHAPES.map(({ id, label }) => ({ value: id, label }));

interface Props<E> {
  value: E;
  onChange: (value: E) => void;
}

/** Mode and opacity, which every effect has. */
function Blend<E extends { mode: BlendMode; opacity: number }>({ value, onChange }: Props<E>) {
  return (
    <>
      <ChoiceField
        label="Blend Mode"
        value={value.mode}
        options={MODES}
        onChange={(mode) => onChange({ ...value, mode })}
      />
      <NumberField
        label="Opacity"
        value={Math.round(value.opacity * 100)}
        min={0}
        max={100}
        unit="%"
        onChange={(v) => onChange({ ...value, opacity: v / 100 })}
      />
    </>
  );
}

function Colour<E extends { color: RGB }>({ value, onChange }: Props<E>) {
  return (
    <ColorField
      label="Color"
      value={value.color}
      onChange={(color) => onChange({ ...value, color })}
    />
  );
}

function Angle<E extends { angle: number }>({ value, onChange }: Props<E>) {
  return (
    <NumberField
      label="Angle"
      value={value.angle}
      min={-180}
      max={180}
      unit="°"
      onChange={(angle) => onChange({ ...value, angle })}
    />
  );
}

function Shadow({ value, onChange, inner }: Props<ShadowEffect> & { inner: boolean }) {
  return (
    <>
      <Section title="Structure">
        <Blend value={value} onChange={onChange} />
        <Colour value={value} onChange={onChange} />
        <Angle value={value} onChange={onChange} />
        <NumberField
          label="Distance"
          value={value.distance}
          min={0}
          max={300}
          unit="px"
          onChange={(distance) => onChange({ ...value, distance })}
        />
        <NumberField
          label={inner ? 'Choke' : 'Spread'}
          value={value.spread}
          min={0}
          max={100}
          unit="%"
          onChange={(spread) => onChange({ ...value, spread })}
        />
        <NumberField
          label="Size"
          value={value.size}
          min={0}
          max={250}
          unit="px"
          onChange={(size) => onChange({ ...value, size })}
        />
      </Section>
    </>
  );
}

function Glow({ value, onChange, inner }: Props<GlowEffect> & { inner: boolean }) {
  return (
    <Section title="Structure">
      <Blend value={value} onChange={onChange} />
      <Colour value={value} onChange={onChange} />
      <NumberField
        label={inner ? 'Choke' : 'Spread'}
        value={value.spread}
        min={0}
        max={100}
        unit="%"
        onChange={(spread) => onChange({ ...value, spread })}
      />
      <NumberField
        label="Size"
        value={value.size}
        min={0}
        max={250}
        unit="px"
        onChange={(size) => onChange({ ...value, size })}
      />
    </Section>
  );
}

function Stroke({ value, onChange }: Props<StrokeEffect>) {
  return (
    <Section title="Structure">
      <NumberField
        label="Size"
        value={value.size}
        min={1}
        max={250}
        unit="px"
        onChange={(size) => onChange({ ...value, size })}
      />
      <ChoiceField
        label="Position"
        value={value.position}
        options={[
          { value: 'outside', label: 'Outside' },
          { value: 'inside', label: 'Inside' },
          { value: 'center', label: 'Center' },
        ]}
        onChange={(position) => onChange({ ...value, position })}
      />
      <Blend value={value} onChange={onChange} />
      <Colour value={value} onChange={onChange} />
    </Section>
  );
}

function ColorOverlay({ value, onChange }: Props<ColorOverlayEffect>) {
  return (
    <Section title="Color">
      <Blend value={value} onChange={onChange} />
      <Colour value={value} onChange={onChange} />
    </Section>
  );
}

function GradientOverlay({ value, onChange }: Props<GradientOverlayEffect>) {
  const first = value.stops[0]?.color ?? { r: 0, g: 0, b: 0 };
  const last = value.stops[value.stops.length - 1]?.color ?? { r: 255, g: 255, b: 255 };
  return (
    <Section title="Gradient">
      <Blend value={value} onChange={onChange} />
      <ColorField
        label="Start"
        value={first}
        onChange={(color) => onChange({ ...value, stops: twoColorStops(color, last) })}
      />
      <ColorField
        label="End"
        value={last}
        onChange={(color) => onChange({ ...value, stops: twoColorStops(first, color) })}
      />
      <CheckField
        label="Reverse"
        checked={value.reverse}
        onChange={(reverse) => onChange({ ...value, reverse })}
      />
      <ChoiceField
        label="Style"
        value={value.shape}
        options={SHAPES}
        onChange={(shape) => onChange({ ...value, shape })}
      />
      <Angle value={value} onChange={onChange} />
    </Section>
  );
}

function Bevel({ value, onChange }: Props<BevelEffect>) {
  return (
    <>
      <Section title="Structure">
        <ChoiceField
          label="Style"
          value={value.style}
          options={[
            { value: 'inner', label: 'Inner Bevel' },
            { value: 'emboss', label: 'Emboss' },
          ]}
          onChange={(style) => onChange({ ...value, style })}
        />
        <NumberField
          label="Depth"
          value={value.depth}
          min={1}
          max={1000}
          unit="%"
          onChange={(depth) => onChange({ ...value, depth })}
        />
        <ChoiceField
          label="Direction"
          value={value.direction}
          options={[
            { value: 'up', label: 'Up' },
            { value: 'down', label: 'Down' },
          ]}
          onChange={(direction) => onChange({ ...value, direction })}
        />
        <NumberField
          label="Size"
          value={value.size}
          min={0}
          max={250}
          unit="px"
          onChange={(size) => onChange({ ...value, size })}
        />
        <NumberField
          label="Soften"
          value={value.soften}
          min={0}
          max={16}
          unit="px"
          onChange={(soften) => onChange({ ...value, soften })}
        />
      </Section>
      <Section title="Shading">
        <Angle value={value} onChange={onChange} />
        <NumberField
          label="Altitude"
          value={value.altitude}
          min={0}
          max={90}
          unit="°"
          onChange={(altitude) => onChange({ ...value, altitude })}
        />
        <ColorField
          label="Highlight"
          value={value.highlight}
          onChange={(highlight) => onChange({ ...value, highlight })}
        />
        <NumberField
          label="Highlight Opacity"
          value={Math.round(value.highlightOpacity * 100)}
          min={0}
          max={100}
          unit="%"
          onChange={(v) => onChange({ ...value, highlightOpacity: v / 100 })}
        />
        <ColorField
          label="Shadow"
          value={value.shadow}
          onChange={(shadow) => onChange({ ...value, shadow })}
        />
        <NumberField
          label="Shadow Opacity"
          value={Math.round(value.shadowOpacity * 100)}
          min={0}
          max={100}
          unit="%"
          onChange={(v) => onChange({ ...value, shadowOpacity: v / 100 })}
        />
      </Section>
    </>
  );
}

/** Settings for one effect; `value` is the effect under `effect`. */
export function EffectEditor<K extends EffectKey>({
  effect,
  value,
  onChange,
}: {
  effect: K;
  value: NonNullable<LayerEffects[K]>;
  onChange: (value: NonNullable<LayerEffects[K]>) => void;
}) {
  // Each case narrows `effect` but not the generic value, hence the casts.
  const change = onChange as (value: NonNullable<LayerEffects[EffectKey]>) => void;
  switch (effect) {
    case 'dropShadow':
      return <Shadow value={value as ShadowEffect} onChange={change} inner={false} />;
    case 'innerShadow':
      return <Shadow value={value as ShadowEffect} onChange={change} inner />;
    case 'outerGlow':
      return <Glow value={value as GlowEffect} onChange={change} inner={false} />;
    case 'innerGlow':
      return <Glow value={value as GlowEffect} onChange={change} inner />;
    case 'stroke':
      return <Stroke value={value as StrokeEffect} onChange={change} />;
    case 'colorOverlay':
      return <ColorOverlay value={value as ColorOverlayEffect} onChange={change} />;
    case 'gradientOverlay':
      return <GradientOverlay value={value as GradientOverlayEffect} onChange={change} />;
    case 'bevel':
      return <Bevel value={value as BevelEffect} onChange={change} />;
    default:
      return null;
  }
}
