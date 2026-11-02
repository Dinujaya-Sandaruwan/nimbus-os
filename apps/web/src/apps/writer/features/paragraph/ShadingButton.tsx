import { PaintBucket } from 'lucide-react';
import { useMemo } from 'react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';

import { selectionRun } from '../../shared/editor/format';
import { selectionPara } from '../../shared/editor/paragraph';
import { activeEditor, useSwatch, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { setShading, wholeParagraphs } from './commands';

/** White, Background 1, Darker 15%: the grey Word's shading starts with. */
const SHADING = 'background1-15';

/** Home ▸ Paragraph ▸ Shading: behind the paragraphs, or the selected text. */
export function ShadingButton() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [pen, setPen] = useSwatch('shading', SHADING);
  const { theme } = docAttrs(editor.doc);
  const current = useMemo(
    () => (wholeParagraphs(editor) ? selectionPara(editor) : selectionRun(editor)).shading,
    [editor],
  );

  return (
    <RibbonButton
      label="Shading"
      icon={
        <ColorIcon
          icon={<PaintBucket size={16} />}
          color={pen === 'auto' ? 'transparent' : (resolveColor(pen, theme) ?? 'transparent')}
        />
      }
      tip={`Color the background behind the selected text or paragraph. (${colorLabel(pen)})`}
      split
      onClick={() => run(setShading(pen))}
      panel={(close) => (
        <ColorPalette
          theme={theme}
          value={current}
          none={{ label: 'No Color', value: 'auto' }}
          onPick={(color) => {
            close();
            setPen(color);
            run(setShading(color));
          }}
        />
      )}
    />
  );
}
