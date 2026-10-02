import { Type } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeEditor, activeView, useWriter, useWriterStore } from '../../shared/editor/store';
import { WordArtGallery } from '../../shared/ui/WordArtGallery';

import { anchorPos } from './textBox';
import { fitWordArt, insertWordArt } from './wordArt';

/** Insert ▸ Text ▸ WordArt: large text in one of Word's styles, in a box of its own. */
export function WordArtButton() {
  const store = useWriterStore();
  const disabled = useWriter((state) => anchorPos(activeEditor(state)) === null);

  return (
    <RibbonButton
      label="WordArt"
      icon={<Type size={16} />}
      disabled={disabled}
      tip="Add a decorative text box to your document."
      panel={(close) => (
        <WordArtGallery
          onPick={(style) => {
            close();
            const writer = store.getState();
            if (!writer.run(insertWordArt(style))) return;
            const view = activeView(store.getState());
            if (view) fitWordArt(view);
            writer.set({ tab: 'shape-format' });
          }}
        />
      )}
    />
  );
}
