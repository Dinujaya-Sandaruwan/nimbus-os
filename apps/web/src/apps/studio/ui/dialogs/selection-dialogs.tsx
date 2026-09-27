/**
 * Select › Modify (Feather, Expand, Contract, Border, Smooth) and
 * Select › Color Range, with a live picture of what it will select.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';

import { selectColorRange, modifySelection } from '../../commands/select';
import type { RGB } from '../../engine/color';
import { renderDocument } from '../../engine/composite';
import type { CombineMode, Mask } from '../../engine/mask';
import { colorRangeMask, type ColorRangeTarget } from '../../engine/mask-ops';
import { resizePixels } from '../../engine/transform';
import type { SelectionModify } from '../../state/dialogs';
import type { ToolApi } from '../../tools/types';
import { Dialog } from './Dialog';
import styles from './dialogs.module.css';
import { CheckField, ChoiceField, ColorField, NumberField } from './fields';

const MODIFY: Record<
  SelectionModify,
  { title: string; label: string; min: number; max: number; step: number; value: number }
> = {
  feather: {
    title: 'Feather Selection',
    label: 'Feather Radius',
    min: 0.1,
    max: 1000,
    step: 0.1,
    value: 5,
  },
  expand: { title: 'Expand Selection', label: 'Expand By', min: 1, max: 500, step: 1, value: 5 },
  contract: {
    title: 'Contract Selection',
    label: 'Contract By',
    min: 1,
    max: 500,
    step: 1,
    value: 5,
  },
  border: { title: 'Border Selection', label: 'Width', min: 1, max: 200, step: 1, value: 10 },
  smooth: {
    title: 'Smooth Selection',
    label: 'Sample Radius',
    min: 1,
    max: 500,
    step: 1,
    value: 2,
  },
};

export function ModifySelectionDialog({
  api,
  op,
  onClose,
}: {
  api: ToolApi;
  op: SelectionModify;
  onClose: () => void;
}) {
  const spec = MODIFY[op];
  const [amount, setAmount] = useState(spec.value);
  return (
    <Dialog
      title={spec.title}
      width={300}
      onOk={() => {
        modifySelection(api, op, amount);
        onClose();
      }}
      onCancel={onClose}
    >
      <NumberField
        label={spec.label}
        value={amount}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        unit="px"
        noSlider
        onChange={setAmount}
      />
    </Dialog>
  );
}

const TARGETS: { value: ColorRangeTarget; label: string }[] = [
  { value: 'sampled', label: 'Sampled Colors' },
  { value: 'highlights', label: 'Highlights' },
  { value: 'midtones', label: 'Midtones' },
  { value: 'shadows', label: 'Shadows' },
  { value: 'skin', label: 'Skin Tones' },
];

const COMBINE: { value: CombineMode; label: string }[] = [
  { value: 'replace', label: 'New Selection' },
  { value: 'add', label: 'Add to Selection' },
  { value: 'subtract', label: 'Subtract from Selection' },
  { value: 'intersect', label: 'Intersect with Selection' },
];

/** The thumbnail's longest side. */
const THUMB = 240;

/** A mask drawn in greys; clicking it reports the pixel under the pointer. */
function MaskThumbnail({ mask, onPick }: { mask: Mask; onPick: (x: number, y: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(mask.width, mask.height);
    for (let i = 0; i < mask.data.length; i++) {
      const v = mask.data[i] ?? 0;
      image.data[i * 4] = v;
      image.data[i * 4 + 1] = v;
      image.data[i * 4 + 2] = v;
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [mask]);
  const onClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    onPick(
      Math.floor(((event.clientX - box.left) / box.width) * mask.width),
      Math.floor(((event.clientY - box.top) / box.height) * mask.height),
    );
  };
  return (
    <canvas
      ref={canvas}
      className={styles.thumbnail}
      width={mask.width}
      height={mask.height}
      title="Click to sample a colour"
      onClick={onClick}
    />
  );
}

export function ColorRangeDialog({ api, onClose }: { api: ToolApi; onClose: () => void }) {
  const [target, setTarget] = useState<ColorRangeTarget>('sampled');
  const [fuzziness, setFuzziness] = useState(40);
  const [color, setColor] = useState<RGB>(() => api.store.getState().foreground);
  const [invert, setInvert] = useState(false);
  const [mode, setMode] = useState<CombineMode>('replace');
  // A small copy of the image, so the picture keeps up with the slider.
  const [small] = useState(() => {
    const { doc } = api.store.getState();
    const scale = Math.min(1, THUMB / Math.max(doc.width, doc.height));
    return resizePixels(renderDocument(doc), doc.width * scale, doc.height * scale, 'bilinear');
  });
  const mask = useMemo(() => {
    const range = colorRangeMask(small, target, fuzziness, color);
    if (invert)
      for (let i = 0; i < range.data.length; i++) range.data[i] = 255 - (range.data[i] ?? 0);
    return range;
  }, [small, target, fuzziness, color, invert]);

  const sample = (x: number, y: number) => {
    const i = (y * small.width + x) * 4;
    setColor({ r: small.data[i] ?? 0, g: small.data[i + 1] ?? 0, b: small.data[i + 2] ?? 0 });
    setTarget('sampled');
  };

  return (
    <Dialog
      title="Color Range"
      width={320}
      onOk={() => {
        selectColorRange(api, { target, fuzziness, color, invert, mode });
        onClose();
      }}
      onCancel={onClose}
    >
      <ChoiceField label="Select" value={target} options={TARGETS} onChange={setTarget} />
      {target === 'sampled' && <ColorField label="Color" value={color} onChange={setColor} />}
      <NumberField label="Fuzziness" value={fuzziness} min={0} max={200} onChange={setFuzziness} />
      <MaskThumbnail mask={mask} onPick={sample} />
      <CheckField label="Invert" checked={invert} onChange={setInvert} />
      <ChoiceField label="Selection" value={mode} options={COMBINE} onChange={setMode} />
    </Dialog>
  );
}
