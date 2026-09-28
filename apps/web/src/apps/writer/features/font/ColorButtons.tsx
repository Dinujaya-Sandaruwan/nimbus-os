import { Baseline, Highlighter } from 'lucide-react';

import { setRun } from '../../shared/editor/format';
import { useWriter } from '../../shared/editor/store';
import { colorLabel, HIGHLIGHTS, resolveColor } from '../../shared/model/color';
import { docAttrs } from '../../shared/model/document';
import type { RunProps } from '../../shared/model/types';
import { ColorIcon, ColorPalette, HighlightPalette } from '../../shared/ui/ColorPalette';
import { RibbonButton } from '../../shared/ui/RibbonButton';

const FONT_COLOR = '#ff0000';
const HIGHLIGHT = HIGHLIGHTS.yellow ?? '#ffff00';

/** Remembers the colour picked from a split button, which its click then applies. */
function useSwatch(button: string, fallback: string): [string, (color: string) => void] {
  const swatches = useWriter((state) => state.swatches);
  const set = useWriter((state) => state.set);
  return [
    swatches[button] ?? fallback,
    (color) => set({ swatches: { ...swatches, [button]: color } }),
  ];
}

/** Home ▸ Font ▸ Font Color: the palette, and the last colour picked on a click. */
export function FontColorButton({ run: current }: { run: RunProps }) {
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);
  const [pen, setPen] = useSwatch('fontColor', FONT_COLOR);
  const { theme } = docAttrs(editor.doc);

  const apply = (color: string) => {
    setPen(color);
    run(setRun({ color }));
  };

  return (
    <RibbonButton
      label="Font Color"
      icon={
        <ColorIcon icon={<Baseline size={16} />} color={resolveColor(pen, theme) ?? '#000000'} />
      }
      tip={`Change the color of the text. (${colorLabel(pen)})`}
      split
      onClick={() => run(setRun({ color: pen }))}
      panel={(close) => (
        <ColorPalette
          theme={theme}
          value={current.color}
          none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
          onPick={(color) => {
            close();
            apply(color);
          }}
        />
      )}
    />
  );
}

/** Home ▸ Font ▸ Text Highlight Color, as a highlighter pen. */
export function HighlightButton({ run: current }: { run: RunProps }) {
  const run = useWriter((state) => state.run);
  const [pen, setPen] = useSwatch('highlight', HIGHLIGHT);

  return (
    <RibbonButton
      label="Text Highlight Color"
      icon={<ColorIcon icon={<Highlighter size={16} />} color={pen} />}
      tip="Make text stand out by highlighting it in a bright color."
      split
      onClick={() => run(setRun({ highlight: pen }))}
      panel={(close) => (
        <HighlightPalette
          value={current.highlight}
          onPick={(color) => {
            close();
            if (color) setPen(color);
            run(setRun({ highlight: color }));
          }}
        />
      )}
    />
  );
}
