/**
 * The Color Picker for the foreground or background colour: a
 * saturation/brightness field, a hue strip, the new colour against the
 * current one, and HSB, RGB and hex values.
 */
import { useState, type PointerEvent } from 'react';

import { hsvToRgb, parseHex, rgbToHsv, toCss, toHex, type HSV, type RGB } from '../../engine/color';
import { useSwatches } from '../../state/swatches';
import type { ToolApi } from '../../tools/types';
import styles from './ColorPicker.module.css';
import { Dialog } from './Dialog';
import { NumberField } from './fields';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Tracks a drag over an element as 0–1 fractions of its box. */
function dragHandlers(onMove: (fx: number, fy: number) => void) {
  const report = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    onMove(
      clamp01((event.clientX - box.left) / box.width),
      clamp01((event.clientY - box.top) / box.height),
    );
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      report(event);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) report(event);
    },
  };
}

export function ColorPickerDialog({
  api,
  target,
  onClose,
}: {
  api: ToolApi;
  target: 'foreground' | 'background';
  onClose: () => void;
}) {
  const [current] = useState<RGB>(() => api.store.getState()[target]);
  // HSV is the source of truth, so the hue survives greys and black.
  const [hsv, setHsv] = useState<HSV>(() => rgbToHsv(current));
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const rgb = hsvToRgb(hsv);
  const pure = toCss(hsvToRgb({ h: hsv.h, s: 1, v: 1 }));

  const setRgb = (next: RGB) => {
    const converted = rgbToHsv(next);
    // Keep the hue (and saturation) where the new colour doesn't say.
    setHsv({
      h: converted.s === 0 || converted.v === 0 ? hsv.h : converted.h,
      s: converted.v === 0 ? hsv.s : converted.s,
      v: converted.v,
    });
  };

  const field = dragHandlers((fx, fy) => setHsv({ ...hsv, s: fx, v: 1 - fy }));
  const strip = dragHandlers((_, fy) => setHsv({ ...hsv, h: Math.min(359.99, fy * 360) }));

  return (
    <Dialog
      title={`Color Picker (${target === 'foreground' ? 'Foreground' : 'Background'} Color)`}
      width={420}
      onOk={() => {
        api.store.getState().setColors({ [target]: rgb });
        useSwatches.getState().used(rgb);
        onClose();
      }}
      onCancel={onClose}
    >
      <div className={styles.picker}>
        <div
          className={styles.field}
          style={{ backgroundColor: pure }}
          role="slider"
          aria-label="Saturation and brightness"
          aria-valuenow={Math.round(hsv.s * 100)}
          {...field}
        >
          <div
            className={styles.fieldHandle}
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
          />
        </div>
        <div
          className={styles.strip}
          role="slider"
          aria-label="Hue"
          aria-valuenow={Math.round(hsv.h)}
          {...strip}
        >
          <div className={styles.stripHandle} style={{ top: `${(hsv.h / 360) * 100}%` }} />
        </div>
        <div className={styles.side}>
          <div className={styles.compare}>
            <div className={styles.caption}>new</div>
            <div
              className={`${styles.swatch} ${styles.newSwatch}`}
              style={{ background: toCss(rgb) }}
            />
            <button
              type="button"
              className={`${styles.swatch} ${styles.currentSwatch}`}
              style={{ background: toCss(current) }}
              aria-label="Back to the current colour"
              onClick={() => setRgb(current)}
            />
            <div className={styles.caption}>current</div>
          </div>
          <div className={styles.values}>
            <NumberField
              label="H"
              value={Math.round(hsv.h)}
              min={0}
              max={359}
              unit="°"
              noSlider
              onChange={(h) => setHsv({ ...hsv, h })}
            />
            <NumberField
              label="S"
              value={Math.round(hsv.s * 100)}
              min={0}
              max={100}
              unit="%"
              noSlider
              onChange={(s) => setHsv({ ...hsv, s: s / 100 })}
            />
            <NumberField
              label="B"
              value={Math.round(hsv.v * 100)}
              min={0}
              max={100}
              unit="%"
              noSlider
              onChange={(v) => setHsv({ ...hsv, v: v / 100 })}
            />
            {(['r', 'g', 'b'] as const).map((channel) => (
              <NumberField
                key={channel}
                label={channel.toUpperCase()}
                value={rgb[channel]}
                min={0}
                max={255}
                noSlider
                onChange={(v) => setRgb({ ...rgb, [channel]: v })}
              />
            ))}
            <label className={styles.hex}>
              #
              <input
                aria-label="Hex"
                value={hexDraft ?? toHex(rgb).slice(1)}
                maxLength={7}
                onChange={(event) => setHexDraft(event.target.value)}
                onBlur={() => {
                  const parsed = hexDraft === null ? null : parseHex(hexDraft);
                  if (parsed) setRgb(parsed);
                  setHexDraft(null);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || hexDraft === null) return;
                  const parsed = parseHex(hexDraft);
                  if (parsed) setRgb(parsed);
                  setHexDraft(null);
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
