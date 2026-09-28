import { setRun } from '../../shared/editor/format';
import { useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import {
  completeFont,
  FONT_NAMES,
  fontLabel,
  parseFont,
  parseSize,
  sizeLabel,
} from '../../shared/model/fontBoxes';
import { FONT_SIZES, fontStack, resolveFont } from '../../shared/model/fonts';
import type { RunProps } from '../../shared/model/types';
import { ComboBox, type ComboSection } from '../../shared/ui/ComboBox';

/** Home ▸ Font's font box: theme fonts first, then every font drawn in itself. */
export function FontNameBox({ run: current }: { run: RunProps }) {
  const editor = useWriter((state) => state.editor);
  const view = useWriter((state) => state.view);
  const run = useWriter((state) => state.run);
  const { theme } = docAttrs(editor.doc);

  const sections = (): ComboSection[] => [
    {
      title: 'Theme Fonts',
      options: (['+heading', '+body'] as const).map((font) => {
        const name = resolveFont(font, theme);
        return {
          value: font,
          text: name,
          hint: font === '+body' ? '(Body)' : '(Headings)',
          style: { fontFamily: fontStack(name) },
          selected: current.font === font,
        };
      }),
    },
    {
      title: 'All Fonts',
      options: FONT_NAMES.map((name) => ({
        value: name,
        text: name,
        style: { fontFamily: fontStack(name) },
        selected: current.font === name,
      })),
    },
  ];

  return (
    <ComboBox
      label="Font"
      value={fontLabel(current.font, theme)}
      width={132}
      tip="Pick a new font for the text."
      sections={sections}
      complete={completeFont}
      onPick={(font) => run(setRun({ font }))}
      onCommit={(text) => {
        const font = parseFont(text, theme);
        if (font) run(setRun({ font }));
      }}
      onDone={() => view?.focus()}
    />
  );
}

/** Home ▸ Font's size box: Word's sizes, or any half point typed in. */
export function FontSizeBox({ run: current }: { run: RunProps }) {
  const view = useWriter((state) => state.view);
  const run = useWriter((state) => state.run);

  const sections = (): ComboSection[] => [
    {
      options: FONT_SIZES.map((size) => ({
        value: String(size),
        text: String(size),
        selected: current.size === size,
      })),
    },
  ];

  const apply = (text: string) => {
    const size = parseSize(text);
    if (size !== null) run(setRun({ size }));
  };

  return (
    <ComboBox
      label="Font Size"
      value={sizeLabel(current.size)}
      width={48}
      tip="Change the size of the text."
      sections={sections}
      onPick={apply}
      onCommit={apply}
      onDone={() => view?.focus()}
    />
  );
}
