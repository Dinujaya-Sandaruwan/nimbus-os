/**
 * The Properties panel's sections, one per kind of thing selected: an
 * adjustment, a fill, type, a layer's position, a mask, or the document.
 */
import { AlignCenter, AlignLeft, AlignRight, Link, Unlink } from 'lucide-react';
import { useState } from 'react';

import { defaultAdjustment } from '../../engine/adjustments';
import { renderDocument } from '../../engine/composite';
import {
  updateLayer,
  type AdjustmentLayer,
  type Doc,
  type FillLayer,
  type Layer,
  type LayerMask,
  type TextLayer,
} from '../../engine/document';
import { GRADIENT_SHAPES, twoColorStops } from '../../engine/gradient';
import { histogram } from '../../engine/histogram';
import { fontChoices } from '../../state/fonts';
import type { ToolApi } from '../../tools/types';
import { AdjustmentEditor } from '../dialogs/adjustment-editors';
import { CheckField, ChoiceField, ColorField, Columns, NumberField } from '../dialogs/fields';
import {
  applyMask,
  deleteMask,
  invertMask,
  layerBounds,
  maskToSelection,
  placeLayer,
  setAdjustment,
  setFill,
  setMask,
  setText,
  toggleMaskLink,
} from './properties-actions';
import styles from './Properties.module.css';
import panel from './Panels.module.css';

const SHAPES = GRADIENT_SHAPES.map(({ id, label }) => ({ value: id, label }));
/** Histograms sample about this many pixels. */
const SAMPLES = 250_000;

/** What an adjustment layer sees: the document with it hidden. */
function belowHistogram(doc: Doc, id: string) {
  const layers = updateLayer(doc.layers, id, (l) => ({ ...l, visible: false }));
  const pixels = renderDocument({ ...doc, layers });
  return histogram(pixels, Math.max(1, Math.floor((pixels.width * pixels.height) / SAMPLES)));
}

export function AdjustmentProperties({ api, layer }: { api: ToolApi; layer: AdjustmentLayer }) {
  // Read once per layer (the panel keys this section by layer id).
  const [counts] = useState(() => belowHistogram(api.store.getState().doc, layer.id));
  return (
    <div className={styles.propertySection}>
      <AdjustmentEditor
        value={layer.adjustment}
        histogram={counts}
        onChange={(adjustment) => setAdjustment(api, layer.id, adjustment)}
      />
      <button
        type="button"
        className={panel.textButton}
        onClick={() => setAdjustment(api, layer.id, defaultAdjustment(layer.adjustment.kind))}
      >
        Reset to Defaults
      </button>
    </div>
  );
}

export function FillProperties({ api, layer }: { api: ToolApi; layer: FillLayer }) {
  const { fill } = layer;
  if (fill.type === 'color') {
    return (
      <div className={styles.propertySection}>
        <ColorField
          label="Color"
          value={fill.color}
          onChange={(color) => setFill(api, layer.id, { ...fill, color })}
        />
      </div>
    );
  }
  const first = fill.stops[0]?.color ?? { r: 0, g: 0, b: 0 };
  const last = fill.stops[fill.stops.length - 1]?.color ?? { r: 255, g: 255, b: 255 };
  return (
    <div className={styles.propertySection}>
      <Columns>
        <ColorField
          label="Start"
          value={first}
          onChange={(color) =>
            setFill(api, layer.id, { ...fill, stops: twoColorStops(color, last) })
          }
        />
        <ColorField
          label="End"
          value={last}
          onChange={(color) =>
            setFill(api, layer.id, { ...fill, stops: twoColorStops(first, color) })
          }
        />
      </Columns>
      <ChoiceField
        label="Style"
        value={fill.shape}
        options={SHAPES}
        onChange={(shape) => setFill(api, layer.id, { ...fill, shape })}
      />
      <NumberField
        label="Angle"
        value={fill.angle}
        min={-180}
        max={180}
        unit="°"
        onChange={(angle) => setFill(api, layer.id, { ...fill, angle })}
      />
      <NumberField
        label="Scale"
        value={Math.round(fill.scale * 100)}
        min={10}
        max={1000}
        unit="%"
        onChange={(scale) => setFill(api, layer.id, { ...fill, scale: scale / 100 })}
      />
      <CheckField
        label="Reverse"
        checked={fill.reverse}
        onChange={(reverse) => setFill(api, layer.id, { ...fill, reverse })}
      />
    </div>
  );
}

const ALIGNS = [
  { value: 'left', label: 'Left align text', icon: <AlignLeft size={13} /> },
  { value: 'center', label: 'Centre text', icon: <AlignCenter size={13} /> },
  { value: 'right', label: 'Right align text', icon: <AlignRight size={13} /> },
] as const;

export function TextProperties({ api, layer }: { api: ToolApi; layer: TextLayer }) {
  const { text } = layer;
  const [failed, setFailed] = useState(false);
  const edit = (patch: Parameters<typeof setText>[2]) => setFailed(!setText(api, layer.id, patch));
  return (
    <div className={styles.propertySection}>
      <ChoiceField
        label="Font"
        value={text.font}
        options={fontChoices(text.font)}
        onChange={(font) => edit({ font })}
      />
      <Columns>
        <NumberField
          label="Size"
          value={text.size}
          min={1}
          max={1296}
          step={0.5}
          unit="pt"
          noSlider
          onChange={(size) => edit({ size })}
        />
        <ChoiceField
          label="Weight"
          value={String(text.weight)}
          options={[
            { value: '300', label: 'Light' },
            { value: '400', label: 'Regular' },
            { value: '500', label: 'Medium' },
            { value: '700', label: 'Bold' },
            { value: '900', label: 'Black' },
          ]}
          onChange={(weight) => edit({ weight: Number(weight) })}
        />
      </Columns>
      <Columns>
        <NumberField
          label="Leading"
          value={text.lineHeight}
          min={0.5}
          max={4}
          step={0.05}
          noSlider
          onChange={(lineHeight) => edit({ lineHeight })}
        />
        <NumberField
          label="Tracking"
          value={text.tracking}
          min={-200}
          max={1000}
          noSlider
          onChange={(tracking) => edit({ tracking })}
        />
      </Columns>
      <ColorField label="Color" value={text.color} onChange={(color) => edit({ color })} />
      <div className={styles.propertyRow}>
        {ALIGNS.map(({ value, label, icon }) => (
          <button
            key={value}
            type="button"
            className={panel.iconButton}
            aria-label={label}
            title={label}
            aria-pressed={text.align === value}
            onClick={() => edit({ align: value })}
          >
            {icon}
          </button>
        ))}
        <span className={styles.propertySpacer} />
        <CheckField label="Italic" checked={text.italic} onChange={(italic) => edit({ italic })} />
        <CheckField
          label="Underline"
          checked={text.underline}
          onChange={(underline) => edit({ underline })}
        />
      </div>
      {failed && <p className={styles.propertyNote}>Type can’t be drawn here.</p>}
    </div>
  );
}

export function TransformProperties({ api, layer }: { api: ToolApi; layer: Layer }) {
  const bounds = layerBounds(layer);
  if (!bounds) return null;
  const locked = layer.locks.position;
  return (
    <div className={styles.propertySection}>
      <Columns>
        <NumberField
          label="W"
          value={bounds.width}
          min={0}
          max={bounds.width}
          unit="px"
          noSlider
          disabled
          onChange={() => undefined}
        />
        <NumberField
          label="H"
          value={bounds.height}
          min={0}
          max={bounds.height}
          unit="px"
          noSlider
          disabled
          onChange={() => undefined}
        />
      </Columns>
      <Columns>
        <NumberField
          label="X"
          value={bounds.x}
          min={-100_000}
          max={100_000}
          unit="px"
          noSlider
          disabled={locked}
          onChange={(x) => placeLayer(api, layer.id, Math.round(x), bounds.y)}
        />
        <NumberField
          label="Y"
          value={bounds.y}
          min={-100_000}
          max={100_000}
          unit="px"
          noSlider
          disabled={locked}
          onChange={(y) => placeLayer(api, layer.id, bounds.x, Math.round(y))}
        />
      </Columns>
    </div>
  );
}

export function MaskProperties({
  api,
  layer,
  mask,
}: {
  api: ToolApi;
  layer: Layer;
  mask: LayerMask;
}) {
  return (
    <div className={styles.propertySection}>
      <NumberField
        label="Density"
        value={Math.round(mask.density * 100)}
        min={0}
        max={100}
        unit="%"
        onChange={(v) => setMask(api, layer.id, 'Mask Density', { density: v / 100 })}
      />
      <NumberField
        label="Feather"
        value={mask.feather}
        min={0}
        max={250}
        step={0.1}
        unit="px"
        onChange={(feather) => setMask(api, layer.id, 'Mask Feather', { feather })}
      />
      <div className={styles.propertyButtons}>
        <button
          type="button"
          className={panel.textButton}
          onClick={() => invertMask(api, layer.id)}
        >
          Invert
        </button>
        <button
          type="button"
          className={panel.textButton}
          onClick={() => maskToSelection(api, layer.id)}
        >
          Load Selection
        </button>
        <button
          type="button"
          className={panel.textButton}
          onClick={() =>
            setMask(api, layer.id, mask.enabled ? 'Disable Layer Mask' : 'Enable Layer Mask', {
              enabled: !mask.enabled,
            })
          }
        >
          {mask.enabled ? 'Disable' : 'Enable'}
        </button>
        <button
          type="button"
          className={panel.iconButton}
          aria-label={mask.linked ? 'Unlink mask from layer' : 'Link mask to layer'}
          title={mask.linked ? 'Unlink mask from layer' : 'Link mask to layer'}
          aria-pressed={mask.linked}
          onClick={() => toggleMaskLink(api, layer.id)}
        >
          {mask.linked ? <Link size={13} /> : <Unlink size={13} />}
        </button>
      </div>
      <div className={styles.propertyButtons}>
        {layer.kind === 'pixel' && (
          <button
            type="button"
            className={panel.textButton}
            onClick={() => applyMask(api, layer.id)}
          >
            Apply Mask
          </button>
        )}
        <button
          type="button"
          className={panel.textButton}
          onClick={() => deleteMask(api, layer.id)}
        >
          Delete Mask
        </button>
      </div>
    </div>
  );
}

export function DocumentProperties({ api, doc }: { api: ToolApi; doc: Doc }) {
  const open = (kind: 'canvas-size' | 'image-size') =>
    api.store.getState().set({ dialog: { kind } });
  return (
    <div className={styles.propertySection}>
      <dl className={styles.propertyFacts}>
        <dt>Width</dt>
        <dd>{doc.width} px</dd>
        <dt>Height</dt>
        <dd>{doc.height} px</dd>
        <dt>Resolution</dt>
        <dd>{doc.resolution} ppi</dd>
        <dt>Layers</dt>
        <dd>{doc.layers.length}</dd>
      </dl>
      <div className={styles.propertyButtons}>
        <button type="button" className={panel.textButton} onClick={() => open('canvas-size')}>
          Canvas Size…
        </button>
        <button type="button" className={panel.textButton} onClick={() => open('image-size')}>
          Image Size…
        </button>
      </div>
    </div>
  );
}
