/**
 * Edit › Fill and Edit › Stroke: a colour painted over the selection, or
 * along its edge, with a blend mode and opacity.
 */
import { useState } from 'react';

import { BLEND_MODE_GROUPS, type BlendMode } from '../../engine/blend';
import type { RGB } from '../../engine/color';
import type { StrokeLocation } from '../../engine/mask-ops';
import { fillWith, strokeWith } from '../../tools/fill';
import type { ToolApi } from '../../tools/types';
import { Dialog } from './Dialog';
import { CheckField, ChoiceField, ColorField, NumberField, Section } from './fields';

const MODES = BLEND_MODE_GROUPS.flat().map(({ mode, label }) => ({ value: mode, label }));

type Contents = 'foreground' | 'background' | 'color' | 'black' | 'gray' | 'white';

const CONTENTS: { value: Contents; label: string }[] = [
  { value: 'foreground', label: 'Foreground Color' },
  { value: 'background', label: 'Background Color' },
  { value: 'color', label: 'Color…' },
  { value: 'black', label: 'Black' },
  { value: 'gray', label: '50% Gray' },
  { value: 'white', label: 'White' },
];

const LOCATIONS: { value: StrokeLocation; label: string }[] = [
  { value: 'inside', label: 'Inside' },
  { value: 'center', label: 'Center' },
  { value: 'outside', label: 'Outside' },
];

function Blending({
  mode,
  opacity,
  preserve,
  onMode,
  onOpacity,
  onPreserve,
}: {
  mode: BlendMode;
  opacity: number;
  preserve: boolean;
  onMode: (mode: BlendMode) => void;
  onOpacity: (opacity: number) => void;
  onPreserve: (preserve: boolean) => void;
}) {
  return (
    <Section title="Blending">
      <ChoiceField label="Mode" value={mode} options={MODES} onChange={onMode} />
      <NumberField
        label="Opacity"
        value={opacity}
        min={0}
        max={100}
        unit="%"
        onChange={onOpacity}
      />
      <CheckField label="Preserve Transparency" checked={preserve} onChange={onPreserve} />
    </Section>
  );
}

interface DialogProps {
  api: ToolApi;
  onClose: () => void;
}

export function FillDialog({ api, onClose }: DialogProps) {
  const [contents, setContents] = useState<Contents>('foreground');
  const [color, setColor] = useState<RGB>(() => api.store.getState().foreground);
  const [mode, setMode] = useState<BlendMode>('normal');
  const [opacity, setOpacity] = useState(100);
  const [preserve, setPreserve] = useState(false);
  return (
    <Dialog
      title="Fill"
      width={320}
      onOk={() => {
        fillWith(api, contents === 'color' ? color : contents, {
          mode,
          opacity: opacity / 100,
          preserveAlpha: preserve,
        });
        onClose();
      }}
      onCancel={onClose}
    >
      <ChoiceField label="Contents" value={contents} options={CONTENTS} onChange={setContents} />
      {contents === 'color' && <ColorField label="Color" value={color} onChange={setColor} />}
      <Blending
        mode={mode}
        opacity={opacity}
        preserve={preserve}
        onMode={setMode}
        onOpacity={setOpacity}
        onPreserve={setPreserve}
      />
    </Dialog>
  );
}

export function StrokeDialog({ api, onClose }: DialogProps) {
  const [width, setWidth] = useState(3);
  const [color, setColor] = useState<RGB>(() => api.store.getState().foreground);
  const [location, setLocation] = useState<StrokeLocation>('center');
  const [mode, setMode] = useState<BlendMode>('normal');
  const [opacity, setOpacity] = useState(100);
  const [preserve, setPreserve] = useState(false);
  return (
    <Dialog
      title="Stroke"
      width={320}
      onOk={() => {
        strokeWith(api, {
          width,
          color,
          location,
          mode,
          opacity: opacity / 100,
          preserveAlpha: preserve,
        });
        onClose();
      }}
      onCancel={onClose}
    >
      <Section title="Stroke">
        <NumberField label="Width" value={width} min={1} max={250} unit="px" onChange={setWidth} />
        <ColorField label="Color" value={color} onChange={setColor} />
      </Section>
      <ChoiceField label="Location" value={location} options={LOCATIONS} onChange={setLocation} />
      <Blending
        mode={mode}
        opacity={opacity}
        preserve={preserve}
        onMode={setMode}
        onOpacity={setOpacity}
        onPreserve={setPreserve}
      />
    </Dialog>
  );
}
