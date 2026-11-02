import { Image } from 'lucide-react';
import { useRef } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { typeOfEntry } from '@/system/fs/types';

import { useSheetsStore } from '../../shared/store/store';
import { BusyIcon } from '../../shared/ui/BusyIcon';
import { usePending } from '../../shared/ui/usePending';
import { insertPictureFrom } from './insert';
import { readPictureFile } from './readPicture';

/** Insert > Pictures: a picture from the machine's files, with a spinner while a big one loads. */
export function PicturesButton() {
  const store = useSheetsStore();
  const window = useWindow();
  const chosen = useRef('');
  const reading = usePending(() => insertPictureFrom(store, () => readPictureFile(chosen.current)));
  return (
    <RibbonButton
      label="Pictures"
      icon={
        <BusyIcon busy={reading.spinning}>
          <Image size={22} strokeWidth={1.4} aria-hidden="true" />
        </BusyIcon>
      }
      size="large"
      tip="Insert a picture from your files."
      onClick={() => {
        if (reading.pending) return;
        void showOpenDialog({
          windowId: window.id,
          title: 'Insert Picture',
          acceptLabel: 'Insert',
          accept: (entry) => typeOfEntry(entry).category === 'image',
        }).then((path) => {
          if (!path) return;
          chosen.current = path;
          reading.run();
        });
      }}
    />
  );
}
