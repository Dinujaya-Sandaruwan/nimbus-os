/**
 * The options bar's controls for the active tool: selections, moving,
 * cropping, sampling, type, shapes and the view tools, and the painting
 * tools from PaintOptions.
 */
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Italic,
  Square,
  SquaresIntersect,
  SquaresSubtract,
  SquaresUnite,
  X,
} from 'lucide-react';

import { actualPixels, fitOnScreen, zoomStep } from '../../commands/view';
import type { TextSpec } from '../../engine/document';
import { commitCrop } from '../../tools/crop';
import type { ToolApi } from '../../tools/types';
import { fontChoices, TEXT_WEIGHTS } from '../../state/fonts';
import { activeLayer, useStudio } from '../../state/store';
import type { SelectionMode, ToolId } from '../../state/tools';
import { setText } from '../panels/properties-actions';
import {
  OptionCheck,
  OptionDivider,
  OptionNumber,
  OptionSegments,
  OptionSelect,
  type Segment,
} from './OptionControls';
import styles from './OptionsBar.module.css';
import { CROP_RATIOS, cropRatioValue, SAMPLE_SIZES, SHAPE_TYPES } from './option-keys';
import {
  BrushOptions,
  BucketOptions,
  GradientOptions,
  HealOptions,
  RetouchOptions,
  SpongeOptions,
  ToneOptions,
} from './PaintOptions';
import { useSetting } from './use-setting';

const SELECTION_MODES: Segment<SelectionMode>[] = [
  { value: 'replace', label: 'New selection', icon: <Square size={14} /> },
  { value: 'add', label: 'Add to selection', icon: <SquaresUnite size={14} /> },
  { value: 'subtract', label: 'Subtract from selection', icon: <SquaresSubtract size={14} /> },
  { value: 'intersect', label: 'Intersect with selection', icon: <SquaresIntersect size={14} /> },
];

const ALIGNS: Segment<TextSpec['align']>[] = [
  { value: 'left', label: 'Left align text', icon: <AlignLeft size={14} /> },
  { value: 'center', label: 'Centre text', icon: <AlignCenter size={14} /> },
  { value: 'right', label: 'Right align text', icon: <AlignRight size={14} /> },
];

function SelectionModes() {
  const [s, set] = useSetting('selection');
  return (
    <OptionSegments
      label="Selection mode"
      value={s.mode}
      segments={SELECTION_MODES}
      onChange={(mode) => set({ mode })}
    />
  );
}

function SelectionOptions({ tool }: { tool: ToolId }) {
  const [s, set] = useSetting('selection');
  return (
    <>
      <SelectionModes />
      <OptionDivider />
      <OptionNumber
        label="Feather"
        value={s.feather}
        min={0}
        max={250}
        step={0.5}
        unit="px"
        onChange={(feather) => set({ feather })}
      />
      {tool !== 'marquee-rect' && (
        <OptionCheck
          label="Anti-alias"
          checked={s.antialias}
          onChange={(antialias) => set({ antialias })}
        />
      )}
    </>
  );
}

function WandOptions() {
  const [s, set] = useSetting('wand');
  const [selection, setSelection] = useSetting('selection');
  return (
    <>
      <SelectionModes />
      <OptionDivider />
      <OptionNumber
        label="Tolerance"
        value={s.tolerance}
        min={0}
        max={255}
        onChange={(tolerance) => set({ tolerance })}
      />
      <OptionCheck
        label="Anti-alias"
        checked={selection.antialias}
        onChange={(antialias) => setSelection({ antialias })}
      />
      <OptionCheck
        label="Contiguous"
        checked={s.contiguous}
        onChange={(contiguous) => set({ contiguous })}
      />
      <OptionCheck
        label="Sample all layers"
        checked={s.sampleAll}
        onChange={(sampleAll) => set({ sampleAll })}
      />
    </>
  );
}

function MoveOptions() {
  const [s, set] = useSetting('move');
  return (
    <>
      <OptionCheck
        label="Auto-select layer"
        checked={s.autoSelect}
        onChange={(autoSelect) => set({ autoSelect })}
      />
      <OptionCheck
        label="Show transform controls"
        checked={s.showTransform}
        onChange={(showTransform) => set({ showTransform })}
      />
    </>
  );
}

function CropOptions({ api }: { api: ToolApi }) {
  const [s, set] = useSetting('crop');
  const cropping = useStudio((state) => state.interaction?.kind === 'crop');
  return (
    <>
      <OptionSelect
        label="Crop ratio"
        hideLabel
        value={cropRatioValue(s.ratio)}
        options={CROP_RATIOS}
        onChange={(value) =>
          set({ ratio: CROP_RATIOS.find((r) => r.value === value)?.ratio ?? null })
        }
      />
      <OptionDivider />
      <OptionCheck
        label="Delete cropped pixels"
        checked={s.deletePixels}
        onChange={(deletePixels) => set({ deletePixels })}
      />
      {cropping && (
        <span className={styles.trailing}>
          <button
            type="button"
            className={styles.action}
            aria-label="Cancel crop"
            title="Cancel crop (Esc)"
            onClick={() => api.store.getState().setInteraction(null)}
          >
            <X size={15} />
          </button>
          <button
            type="button"
            className={styles.action}
            aria-label="Commit crop"
            title="Commit crop (Enter)"
            onClick={() => commitCrop(api)}
          >
            <Check size={15} />
          </button>
        </span>
      )}
    </>
  );
}

function EyedropperOptions() {
  const [s, set] = useSetting('eyedropper');
  return (
    <>
      <OptionSelect
        label="Sample size"
        value={String(s.sample)}
        options={SAMPLE_SIZES}
        onChange={(value) => set({ sample: Number(value) as 1 | 3 | 5 | 11 })}
      />
      <OptionSelect
        label="Sample"
        value={s.sampleAll ? 'all' : 'current'}
        options={[
          { value: 'all', label: 'All Layers' },
          { value: 'current', label: 'Current Layer' },
        ]}
        onChange={(value) => set({ sampleAll: value === 'all' })}
      />
    </>
  );
}

/** Type settings for new text, which also restyle the active type layer. */
function TextOptions({ api }: { api: ToolApi }) {
  const [s, set] = useSetting('text');
  const layer = useStudio(activeLayer);
  const text = layer?.kind === 'text' ? layer.text : null;
  const shown = text ?? s;
  const edit = (patch: Partial<TextSpec> & Partial<typeof s>) => {
    set(patch);
    if (layer?.kind === 'text') setText(api, layer.id, patch);
  };
  return (
    <>
      <OptionSelect
        label="Font"
        hideLabel
        value={shown.font}
        options={fontChoices(shown.font)}
        onChange={(font) => edit({ font })}
      />
      <OptionSelect
        label="Weight"
        hideLabel
        value={String(shown.weight)}
        options={TEXT_WEIGHTS}
        onChange={(weight) => edit({ weight: Number(weight) })}
      />
      <button
        type="button"
        className={styles.action}
        aria-label="Italic"
        title="Italic"
        aria-pressed={shown.italic}
        onClick={() => edit({ italic: !shown.italic })}
      >
        <Italic size={14} />
      </button>
      <OptionNumber
        label="Size"
        value={shown.size}
        min={1}
        max={1296}
        step={0.5}
        unit="pt"
        onChange={(size) => edit({ size })}
      />
      <OptionDivider />
      <OptionSegments
        label="Alignment"
        value={shown.align}
        segments={ALIGNS}
        onChange={(align) => edit({ align })}
      />
      <OptionCheck
        label="Anti-alias"
        checked={s.antialias}
        onChange={(antialias) => set({ antialias })}
      />
    </>
  );
}

function ShapeOptions() {
  const [s, set] = useSetting('shape');
  return (
    <>
      <OptionSelect
        label="Shape"
        value={s.type}
        options={SHAPE_TYPES}
        onChange={(type) => set({ type })}
      />
      <OptionDivider />
      {s.type !== 'line' && (
        <OptionCheck label="Fill" checked={s.fill} onChange={(fill) => set({ fill })} />
      )}
      <OptionCheck label="Stroke" checked={s.stroke} onChange={(stroke) => set({ stroke })} />
      <OptionNumber
        label={s.type === 'line' ? 'Weight' : 'Stroke width'}
        value={s.strokeWidth}
        min={0.5}
        max={288}
        step={0.5}
        unit="px"
        disabled={s.type !== 'line' && !s.stroke}
        onChange={(strokeWidth) => set({ strokeWidth })}
      />
      {s.type === 'rectangle' && (
        <OptionNumber
          label="Radius"
          value={s.radius}
          min={0}
          max={1000}
          unit="px"
          onChange={(radius) => set({ radius })}
        />
      )}
      {(s.type === 'polygon' || s.type === 'star') && (
        <OptionNumber
          label="Sides"
          value={s.sides}
          min={3}
          max={100}
          onChange={(sides) => set({ sides })}
        />
      )}
      {s.type === 'star' && (
        <OptionNumber
          label="Indent"
          value={s.inset}
          min={0.01}
          max={0.99}
          percent
          onChange={(inset) => set({ inset })}
        />
      )}
    </>
  );
}

function ViewOptions({ api, zoom }: { api: ToolApi; zoom: boolean }) {
  return (
    <>
      {zoom && (
        <>
          <button type="button" className={styles.textAction} onClick={() => zoomStep(api, 1)}>
            Zoom In
          </button>
          <button type="button" className={styles.textAction} onClick={() => zoomStep(api, -1)}>
            Zoom Out
          </button>
          <OptionDivider />
        </>
      )}
      <button type="button" className={styles.textAction} onClick={() => actualPixels(api)}>
        100%
      </button>
      <button type="button" className={styles.textAction} onClick={() => fitOnScreen(api)}>
        Fit Screen
      </button>
    </>
  );
}

export function ToolOptions({ api, tool }: { api: ToolApi; tool: ToolId }) {
  switch (tool) {
    case 'brush':
    case 'pencil':
    case 'eraser':
    case 'clone':
      return <BrushOptions tool={tool} />;
    case 'spot-heal':
      return <HealOptions />;
    case 'blur':
    case 'sharpen':
    case 'smudge':
      return <RetouchOptions />;
    case 'dodge':
    case 'burn':
      return <ToneOptions />;
    case 'sponge':
      return <SpongeOptions />;
    case 'bucket':
      return <BucketOptions />;
    case 'gradient':
      return <GradientOptions />;
    case 'marquee-rect':
    case 'marquee-ellipse':
    case 'lasso':
    case 'polygon-lasso':
      return <SelectionOptions tool={tool} />;
    case 'magic-wand':
      return <WandOptions />;
    case 'move':
      return <MoveOptions />;
    case 'crop':
      return <CropOptions api={api} />;
    case 'eyedropper':
      return <EyedropperOptions />;
    case 'text':
      return <TextOptions api={api} />;
    case 'shape':
      return <ShapeOptions />;
    case 'hand':
    case 'zoom':
      return <ViewOptions api={api} zoom={tool === 'zoom'} />;
  }
}
