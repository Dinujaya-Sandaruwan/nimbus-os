/**
 * The Color panel: edits the foreground or background colour live, by
 * RGB, HSB or grey sliders, a hex value, or a pick from the spectrum.
 */
import { useState, type PointerEvent } from 'react';

import {
  hsvToRgb,
  luminance,
  parseHex,
  rgbToHsv,
  sameColor,
  toCss,
  toHex,
  type HSV,
  type RGB,
} from '../../engine/color';
import { useStudio } from '../../state/store';
import { useSwatches } from '../../state/swatches';
import type { ToolApi } from '../../tools/types';
import { ChannelSlider } from './ChannelSlider';
import {
  GRAY_TRACK,
  grayToRgb,
  hsbTrack,
  rgbTrack,
  spectrumAt,
  type ColorMode,
} from './color-tracks';
import styles from './Panels.module.css';

type Target = 'foreground' | 'background';

const MODES: { value: ColorMode; label: string }[] = [
  { value: 'rgb', label: 'RGB Sliders' },
  { value: 'hsb', label: 'HSB Sliders' },
  { value: 'gray', label: 'Grayscale Slider' },
];

function HexField({ color, onChange }: { color: RGB; onChange: (color: RGB) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const parsed = draft === null ? null : parseHex(draft);
    if (parsed) onChange(parsed);
    setDraft(null);
  };
  return (
    <label className={styles.hexField}>
      #
      <input
        aria-label="Hex"
        maxLength={7}
        value={draft ?? toHex(color).slice(1)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
    </label>
  );
}

function Spectrum({ onPick, onDone }: { onPick: (hsv: HSV) => void; onDone: () => void }) {
  const report = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    onPick(
      spectrumAt((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height),
    );
  };
  return (
    <div className={styles.spectrumRow}>
      <div
        className={styles.spectrum}
        aria-label="Colour spectrum"
        title="Click to pick a colour"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          report(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) report(event);
        }}
        onPointerUp={onDone}
      />
      <div className={styles.spectrumEnds}>
        <button
          type="button"
          aria-label="Pick white"
          style={{ background: '#fff' }}
          onClick={() => {
            onPick({ h: 0, s: 0, v: 1 });
            onDone();
          }}
        />
        <button
          type="button"
          aria-label="Pick black"
          style={{ background: '#000' }}
          onClick={() => {
            onPick({ h: 0, s: 0, v: 0 });
            onDone();
          }}
        />
      </div>
    </div>
  );
}

export function ColorPanel({ api }: { api: ToolApi }) {
  const foreground = useStudio((s) => s.foreground);
  const background = useStudio((s) => s.background);
  const [target, setTarget] = useState<Target>('foreground');
  const [mode, setMode] = useState<ColorMode>('hsb');
  const color = target === 'foreground' ? foreground : background;
  // HSB is kept here so the hue survives greys; it follows outside changes.
  const [held, setHeld] = useState<HSV>(() => rgbToHsv(color));
  const hsv = sameColor(hsvToRgb(held), color) ? held : rgbToHsv(color);

  const setColor = (next: RGB) => api.store.getState().setColors({ [target]: next });
  const setHsv = (next: HSV) => {
    setHeld(next);
    setColor(hsvToRgb(next));
  };
  const done = () => useSwatches.getState().used(api.store.getState()[target]);

  const chip = (which: Target, value: RGB, label: string) => (
    <button
      type="button"
      className={styles.colorChip}
      data-which={which}
      aria-label={label}
      aria-pressed={target === which}
      title={`${label} (click again to open the Color Picker)`}
      style={{ background: toCss(value) }}
      onClick={() => {
        if (target === which)
          api.store.getState().set({ dialog: { kind: 'color', target: which } });
        else setTarget(which);
      }}
    />
  );

  return (
    <div className={styles.colorPanel}>
      <div className={styles.colorTop}>
        <div className={styles.colorChips}>
          {chip('background', background, 'Edit background colour')}
          {chip('foreground', foreground, 'Edit foreground colour')}
        </div>
        <div className={styles.colorSliders}>
          {mode === 'rgb' &&
            (['r', 'g', 'b'] as const).map((channel) => (
              <ChannelSlider
                key={channel}
                label={channel.toUpperCase()}
                value={color[channel]}
                max={255}
                track={rgbTrack(color, channel)}
                onChange={(v) => setColor({ ...color, [channel]: v })}
                onDone={done}
              />
            ))}
          {mode === 'hsb' && (
            <>
              <ChannelSlider
                label="H"
                value={Math.round(hsv.h)}
                max={359}
                unit="°"
                track={hsbTrack(hsv, 'h')}
                onChange={(h) => setHsv({ ...hsv, h })}
                onDone={done}
              />
              <ChannelSlider
                label="S"
                value={Math.round(hsv.s * 100)}
                max={100}
                unit="%"
                track={hsbTrack(hsv, 's')}
                onChange={(s) => setHsv({ ...hsv, s: s / 100 })}
                onDone={done}
              />
              <ChannelSlider
                label="B"
                value={Math.round(hsv.v * 100)}
                max={100}
                unit="%"
                track={hsbTrack(hsv, 'v')}
                onChange={(v) => setHsv({ ...hsv, v: v / 100 })}
                onDone={done}
              />
            </>
          )}
          {mode === 'gray' && (
            <ChannelSlider
              label="K"
              value={Math.round(100 - (luminance(color.r, color.g, color.b) / 255) * 100)}
              max={100}
              unit="%"
              track={GRAY_TRACK}
              onChange={(k) => setColor(grayToRgb(k))}
              onDone={done}
            />
          )}
        </div>
      </div>
      <div className={styles.colorFooter}>
        <select
          className={styles.colorMode}
          aria-label="Colour model"
          value={mode}
          onChange={(event) => setMode(event.target.value as ColorMode)}
        >
          {MODES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <HexField
          color={color}
          onChange={(next) => {
            setColor(next);
            useSwatches.getState().used(next);
          }}
        />
      </div>
      <Spectrum onPick={setHsv} onDone={done} />
    </div>
  );
}
