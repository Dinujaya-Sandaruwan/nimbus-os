import { Paintbrush } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useWriter } from '../../shared/editor/store';

import { holdPainter, painterMode, PAINTER_KEYS, togglePainter } from './painter';

/** Home ▸ Clipboard ▸ Format Painter: pressed while the brush is out. */
export function FormatPainterButton() {
  const mode = useWriter((state) => painterMode(state.editor));
  const run = useWriter((state) => state.run);
  return (
    <RibbonButton
      label="Format Painter"
      icon={<Paintbrush size={16} />}
      showLabel
      keys={PAINTER_KEYS.copy}
      tip="Brush the look of the selection onto other text: select this, then select the text to paint. Double-click to paint several places; Esc stops."
      pressed={mode !== null}
      onClick={() => run(togglePainter)}
      onDoubleClick={() => run(holdPainter)}
    />
  );
}
