/**
 * Image › Image Size, Canvas Size and Rotate Canvas › Arbitrary: changes to
 * the whole document, applied as one step on OK.
 */
import { useState } from 'react';

import type { RGB } from '../../engine/color';
import { resizeCanvas, resizeImage, rotateImageBy, type Anchor } from '../../engine/image-ops';
import type { Interpolation } from '../../engine/transform';
import { MAX_SIDE } from '../../io/codec';
import type { ToolApi } from '../../tools/types';
import { AnchorGrid } from './AnchorGrid';
import { Dialog } from './Dialog';
import styles from './dialogs.module.css';
import { CheckField, ChoiceField, Columns, NumberField, Section } from './fields';

type Unit = 'pixels' | 'percent';

const UNITS: { value: Unit; label: string }[] = [
  { value: 'pixels', label: 'Pixels' },
  { value: 'percent', label: 'Percent' },
];

const METHODS: { value: Interpolation; label: string }[] = [
  { value: 'bicubic', label: 'Bicubic (smooth)' },
  { value: 'bilinear', label: 'Bilinear' },
  { value: 'nearest', label: 'Nearest Neighbor (hard edges)' },
];

const megabytes = (width: number, height: number): string => {
  const mb = (width * height * 4) / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(0)}M` : `${mb.toFixed(1)}M`;
};

/** A side typed in `unit`, relative to `base` pixels. */
const toPixels = (value: number, unit: Unit, base: number): number =>
  Math.max(1, Math.min(MAX_SIDE, Math.round(unit === 'percent' ? (base * value) / 100 : value)));
const fromPixels = (pixels: number, unit: Unit, base: number): number =>
  unit === 'percent' ? Math.round((pixels / base) * 10000) / 100 : pixels;

interface DialogProps {
  api: ToolApi;
  onClose: () => void;
}

export function ImageSizeDialog({ api, onClose }: DialogProps) {
  const doc = api.store.getState().doc;
  const [width, setWidth] = useState(doc.width);
  const [height, setHeight] = useState(doc.height);
  const [unit, setUnit] = useState<Unit>('pixels');
  const [constrain, setConstrain] = useState(true);
  const [resample, setResample] = useState(true);
  const [method, setMethod] = useState<Interpolation>('bicubic');
  const [resolution, setResolution] = useState(doc.resolution);
  const ratio = doc.width / doc.height;

  const setSide = (side: 'width' | 'height', value: number) => {
    const base = side === 'width' ? doc.width : doc.height;
    const pixels = toPixels(value, unit, base);
    if (side === 'width') {
      setWidth(pixels);
      if (constrain) setHeight(Math.max(1, Math.min(MAX_SIDE, Math.round(pixels / ratio))));
    } else {
      setHeight(pixels);
      if (constrain) setWidth(Math.max(1, Math.min(MAX_SIDE, Math.round(pixels * ratio))));
    }
  };

  // Without resampling the pixels stay put and only the print size changes.
  const changed = resample ? width !== doc.width || height !== doc.height : false;
  const inches = (pixels: number, dpi: number) => (pixels / dpi).toFixed(2);

  return (
    <Dialog
      title="Image Size"
      onOk={() => {
        const state = api.store.getState();
        const resized = changed ? resizeImage(state.doc, width, height, method) : state.doc;
        if (changed || resolution !== state.doc.resolution) {
          state.commit('Image Size', { ...resized, resolution });
        }
        onClose();
      }}
      onCancel={onClose}
    >
      <div className={styles.info}>
        Image Size: {megabytes(resample ? width : doc.width, resample ? height : doc.height)}
        {changed && <span> (was {megabytes(doc.width, doc.height)})</span>}
      </div>
      <Section title="Dimensions">
        <ChoiceField label="Units" value={unit} options={UNITS} onChange={setUnit} />
        <Columns>
          <NumberField
            label="Width"
            value={fromPixels(resample ? width : doc.width, unit, doc.width)}
            min={unit === 'percent' ? 0.01 : 1}
            max={unit === 'percent' ? (MAX_SIDE / doc.width) * 100 : MAX_SIDE}
            step={unit === 'percent' ? 0.01 : 1}
            noSlider
            disabled={!resample}
            onChange={(v) => setSide('width', v)}
          />
          <NumberField
            label="Height"
            value={fromPixels(resample ? height : doc.height, unit, doc.height)}
            min={unit === 'percent' ? 0.01 : 1}
            max={unit === 'percent' ? (MAX_SIDE / doc.height) * 100 : MAX_SIDE}
            step={unit === 'percent' ? 0.01 : 1}
            noSlider
            disabled={!resample}
            onChange={(v) => setSide('height', v)}
          />
        </Columns>
        <CheckField label="Constrain Proportions" checked={constrain} onChange={setConstrain} />
      </Section>
      <Section title="Print Size">
        <NumberField
          label="Resolution"
          value={resolution}
          min={1}
          max={9999}
          unit="ppi"
          noSlider
          onChange={(dpi) => {
            if (!resample) {
              setResolution(dpi);
              return;
            }
            // Resampling keeps the print size, so the pixels follow the resolution.
            const scale = dpi / resolution;
            setResolution(dpi);
            setWidth(Math.max(1, Math.min(MAX_SIDE, Math.round(width * scale))));
            setHeight(Math.max(1, Math.min(MAX_SIDE, Math.round(height * scale))));
          }}
        />
        <div className={styles.info}>
          {inches(resample ? width : doc.width, resolution)} ×{' '}
          {inches(resample ? height : doc.height, resolution)} in
        </div>
        <CheckField
          label="Resample"
          checked={resample}
          onChange={(on) => {
            setResample(on);
            if (!on) {
              setWidth(doc.width);
              setHeight(doc.height);
            }
          }}
        />
        {resample && (
          <ChoiceField label="Method" value={method} options={METHODS} onChange={setMethod} />
        )}
      </Section>
    </Dialog>
  );
}

type Extension = 'background' | 'foreground' | 'white' | 'black' | 'transparent';

const EXTENSIONS: { value: Extension; label: string }[] = [
  { value: 'background', label: 'Background' },
  { value: 'foreground', label: 'Foreground' },
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'transparent', label: 'Transparent' },
];

export function CanvasSizeDialog({ api, onClose }: DialogProps) {
  const doc = api.store.getState().doc;
  const [unit, setUnit] = useState<Unit>('pixels');
  const [relative, setRelative] = useState(false);
  // Typed values, in the unit and relative or absolute as chosen.
  const [width, setWidth] = useState(doc.width);
  const [height, setHeight] = useState(doc.height);
  const [anchor, setAnchor] = useState<Anchor>('center');
  const [extension, setExtension] = useState<Extension>('background');

  const target = (value: number, base: number): number =>
    relative
      ? Math.max(
          1,
          Math.min(
            MAX_SIDE,
            base + (unit === 'percent' ? Math.round((base * value) / 100) : Math.round(value)),
          ),
        )
      : toPixels(value, unit, base);
  const newWidth = target(width, doc.width);
  const newHeight = target(height, doc.height);

  const shown = (pixels: number, base: number) =>
    relative ? fromPixels(pixels - base, unit, base) : fromPixels(pixels, unit, base);
  const switchTo = (nextUnit: Unit, nextRelative: boolean) => {
    const show = (pixels: number, base: number) =>
      nextRelative ? fromPixels(pixels - base, nextUnit, base) : fromPixels(pixels, nextUnit, base);
    setWidth(show(newWidth, doc.width));
    setHeight(show(newHeight, doc.height));
    setUnit(nextUnit);
    setRelative(nextRelative);
  };

  const fill = (): RGB | null => {
    const { foreground, background } = api.store.getState();
    switch (extension) {
      case 'background':
        return background;
      case 'foreground':
        return foreground;
      case 'white':
        return { r: 255, g: 255, b: 255 };
      case 'black':
        return { r: 0, g: 0, b: 0 };
      case 'transparent':
        return null;
    }
  };

  const bound = (base: number) => {
    const lowPixels = relative ? 1 - base : 1;
    const highPixels = relative ? MAX_SIDE - base : MAX_SIDE;
    return {
      min: unit === 'percent' ? (lowPixels / base) * 100 : lowPixels,
      max: unit === 'percent' ? (highPixels / base) * 100 : highPixels,
    };
  };

  return (
    <Dialog
      title="Canvas Size"
      onOk={() => {
        const state = api.store.getState();
        if (newWidth !== state.doc.width || newHeight !== state.doc.height) {
          state.commit('Canvas Size', resizeCanvas(state.doc, newWidth, newHeight, anchor, fill()));
        }
        onClose();
      }}
      onCancel={onClose}
    >
      <div className={styles.info}>
        Current Size: {doc.width} × {doc.height} px ({megabytes(doc.width, doc.height)})
      </div>
      <Section title="New Size">
        <div className={styles.info}>
          {newWidth} × {newHeight} px ({megabytes(newWidth, newHeight)})
        </div>
        <ChoiceField
          label="Units"
          value={unit}
          options={UNITS}
          onChange={(u) => switchTo(u, relative)}
        />
        <Columns>
          <NumberField
            label="Width"
            value={shown(newWidth, doc.width)}
            {...bound(doc.width)}
            step={unit === 'percent' ? 0.01 : 1}
            noSlider
            onChange={setWidth}
          />
          <NumberField
            label="Height"
            value={shown(newHeight, doc.height)}
            {...bound(doc.height)}
            step={unit === 'percent' ? 0.01 : 1}
            noSlider
            onChange={setHeight}
          />
        </Columns>
        <CheckField label="Relative" checked={relative} onChange={(r) => switchTo(unit, r)} />
        <div className={styles.anchorRow}>
          <span className={styles.label}>Anchor</span>
          <AnchorGrid value={anchor} onChange={setAnchor} />
        </div>
      </Section>
      <ChoiceField
        label="Canvas extension color"
        value={extension}
        options={EXTENSIONS}
        onChange={setExtension}
      />
    </Dialog>
  );
}

export function RotateDialog({ api, onClose }: DialogProps) {
  const [angle, setAngle] = useState(0);
  const [clockwise, setClockwise] = useState(true);
  const [method, setMethod] = useState<Interpolation>('bicubic');
  return (
    <Dialog
      title="Rotate Canvas"
      width={300}
      okDisabled={angle === 0}
      onOk={() => {
        const state = api.store.getState();
        const degrees = clockwise ? angle : -angle;
        state.commit('Rotate Canvas', rotateImageBy(state.doc, degrees, method));
        onClose();
      }}
      onCancel={onClose}
    >
      <NumberField
        label="Angle"
        value={angle}
        min={0}
        max={359.99}
        step={0.01}
        unit="°"
        onChange={setAngle}
      />
      <ChoiceField
        label="Direction"
        value={clockwise ? 'cw' : 'ccw'}
        options={[
          { value: 'cw', label: 'Clockwise' },
          { value: 'ccw', label: 'Counterclockwise' },
        ]}
        onChange={(v) => setClockwise(v === 'cw')}
      />
      <ChoiceField label="Method" value={method} options={METHODS} onChange={setMethod} />
    </Dialog>
  );
}
