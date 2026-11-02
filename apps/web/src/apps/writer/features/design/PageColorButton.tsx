import { PaintBucket } from 'lucide-react';

import { ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';

import { useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { setPageColor } from './page';

/** Design ▸ Page Background ▸ Page Color. */
export function PageColorButton() {
  const run = useWriter((state) => state.runBody);
  const { theme, background } = useWriter((state) => docAttrs(state.editor.doc));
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
