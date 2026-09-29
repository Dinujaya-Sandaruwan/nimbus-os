import { PaintBucket } from 'lucide-react';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { ColorPalette } from '../../shared/ui/ColorPalette';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import { setPageColor } from './page';

/** Design ▸ Page Background ▸ Page Color. */
export function PageColorButton() {
  const run = useWriter((state) => state.run);
  const { theme, background } = useWriter((state) => docAttrs(activeEditor(state).doc));
  return (
    <RibbonButton
      label="Page Color"
      size="large"
      icon={<PaintBucket size={26} />}
      tip="Change the color of the page."
      panel={(close) => (
        <ColorPalette
          theme={theme}
          value={background ?? undefined}
          none={{ label: 'No Color', value: 'none' }}
          onPick={(color) => {
            close();
            run(setPageColor(color === 'none' ? null : color));
          }}
        />
      )}
    />
  );
}
