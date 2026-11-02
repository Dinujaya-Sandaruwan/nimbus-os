/** Pictures, shapes and text boxes: Insert's buttons, some of them on Home too. */
import { newBoxByDrawing } from './drawing';
import { Image as ImageIcon, Shapes, Type } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { fs } from '@/system/fs';
import { dirname } from '@/system/fs/paths';

import { choosePicture, insertPicturePath } from '../../shared/store/pictures';
import { useSlides, useSlidesApi } from '../../shared/store/store';
import { Spinner } from '../../shared/ui/Spinner';
import { usePending } from '../../shared/ui/usePending';

import { ShapeGallery } from './ShapeGallery';

export function PicturesButton({ windowId }: { windowId: string }) {
  const store = useSlidesApi();
  const pending = usePending();
  return (
    <RibbonButton
      label="Pictures"
      size="large"
      icon={pending.spinning ? <Spinner size={24} label="Inserting" /> : <ImageIcon size={24} />}
      tip="Put a picture from your files on the slide."
      disabled={pending.busy}
      onClick={() => {
        pending.run(async () => {
          const { path } = store.getState();
          const chosen = await choosePicture(windowId, path ? dirname(path) : fs.home());
          if (chosen) await insertPicturePath(store, chosen);
        });
      }}
    />
  );
}

export function ShapesButton({ size }: { size: 'large' | 'small' }) {
  return (
    <RibbonButton
      label="Shapes"
      size={size}
      showLabel
      icon={<Shapes size={size === 'large' ? 24 : 16} />}
      tip="Pick a shape, then drag on the slide to draw it."
      panel={(close) => <ShapeGallery onDone={close} />}
    />
  );
}

export function TextBoxButton({ size }: { size: 'large' | 'small' }) {
  const store = useSlidesApi();
  const armed = useSlides((state) => state.drawing?.textBox === true);
  return (
    <RibbonButton
      label="Text Box"
      size={size}
      showLabel
      icon={<Type size={size === 'large' ? 24 : 16} />}
      pressed={armed}
      tip="Drag on the slide to draw a box for text."
      onClick={() => {
        store.getState().set({ drawing: armed ? null : newBoxByDrawing });
      }}
    />
  );
}
