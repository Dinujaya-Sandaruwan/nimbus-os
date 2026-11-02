import { Type } from 'lucide-react';
import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { selectionRun, setRun } from '../../shared/editor/format';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { wordArtPatch } from '../../shared/model/textEffects';
import { WordArtGallery } from '../../shared/ui/WordArtGallery';

import { FontColorButton } from './ColorButtons';
import { TextEffectsButton } from './TextEffectsButton';

/**
 * Shape Format ▸ WordArt Styles: the text in a box, or all of it when the
 * box is selected, in a WordArt style, colour or effect.
 */
export function WordArtStylesGroup() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const current = useMemo(() => selectionRun(editor), [editor]);

  return (
    <RibbonGroup label="WordArt Styles">
      <RibbonButton
        label="Quick Styles"
        size="large"
        icon={<Type size={26} />}
        tip="Give the text a WordArt style."
        panel={(close) => (
          <WordArtGallery
            onPick={(style) => {
              close();
              run(setRun(wordArtPatch(style)));
            }}
          />
        )}
      />
      <Rows>
        <Row>
          <FontColorButton run={current} label="Text Fill" />
        </Row>
        <Row>
          <TextEffectsButton run={current} label="Text Effects" />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
