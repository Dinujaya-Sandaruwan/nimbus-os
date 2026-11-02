import { HardDrive, Image } from 'lucide-react';
import { useState } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { notify } from '@/stores/notifications';
import { typeOfEntry } from '@/system/fs/types';

import { readPicture } from '../../shared/editor/readPicture';
import { BusyIcon } from '../../shared/editor/Spinner';
import { activeEditor, useWriter } from '../../shared/editor/store';

import { canInsertPicture, insertPicture } from './insertPicture';

/** Insert ▸ Illustrations: pictures from the machine's files. */
export function PicturesGroup() {
  const window = useWindow();
  const run = useWriter((state) => state.run);
  const setTab = useWriter((state) => state.set);
  const editor = useWriter(activeEditor);
  const [reading, setReading] = useState(false);

  const fromDevice = async () => {
    const path = await showOpenDialog({
      windowId: window.id,
      title: 'Insert Picture',
      acceptLabel: 'Insert',
      accept: (entry) => typeOfEntry(entry).category === 'image',
    });
    if (!path) return;
    setReading(true);
    try {
      run(insertPicture(await readPicture(path)));
      setTab({ tab: 'picture-format' });
    } catch {
      notify({
        appId: 'writer',
        title: 'Writer can’t insert this picture',
        body: 'The file couldn’t be read as a picture.',
      });
    } finally {
      setReading(false);
    }
  };

  return (
    <RibbonGroup label="Illustrations">
      <RibbonButton
        label="Pictures"
        icon={
          <BusyIcon busy={reading} size={28}>
            <Image size={28} />
          </BusyIcon>
        }
        size="large"
        tip="Insert pictures from your computer."
        disabled={reading || !canInsertPicture(editor)}
        menu={() => [
          { type: 'header', label: 'Insert Picture From' },
          {
            label: 'This Device…',
            icon: <HardDrive size={14} />,
            onSelect: () => void fromDevice(),
          },
        ]}
      />
    </RibbonGroup>
  );
}
