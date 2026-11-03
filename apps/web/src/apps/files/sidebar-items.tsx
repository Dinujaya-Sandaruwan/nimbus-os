import {
  AppWindow,
  BookOpen,
  Download,
  FileText,
  FolderCode,
  HardDrive,
  House,
  Image,
  Monitor,
  Music,
  Trash2,
  Video,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { join } from '@/system/fs/paths';
import { trashFilesDir } from '@/system/fs/trash';

export interface SidebarItem {
  label: string;
  path: string;
  icon: ReactNode;
}

export function sidebarSections(home: string): { title: string; items: SidebarItem[] }[] {
  return [
    {
      title: 'Favorites',
      items: [
        { label: 'Home', path: home, icon: <House size={15} /> },
        { label: 'Desktop', path: join(home, 'Desktop'), icon: <Monitor size={15} /> },
        { label: 'Documents', path: join(home, 'Documents'), icon: <FileText size={15} /> },
        { label: 'Downloads', path: join(home, 'Downloads'), icon: <Download size={15} /> },
        {
          label: 'Development Tools',
          path: join(home, 'Development Tools'),
          icon: <FolderCode size={15} />,
        },
        { label: 'Books', path: join(home, 'Books'), icon: <BookOpen size={15} /> },
        { label: 'Pictures', path: join(home, 'Pictures'), icon: <Image size={15} /> },
        { label: 'Music', path: join(home, 'Music'), icon: <Music size={15} /> },
        { label: 'Videos', path: join(home, 'Videos'), icon: <Video size={15} /> },
      ],
    },
    {
      title: 'Locations',
      items: [
        { label: 'Nimbus Disk', path: '/', icon: <HardDrive size={15} /> },
        { label: 'Applications', path: '/usr/bin', icon: <AppWindow size={15} /> },
        { label: 'Trash', path: trashFilesDir(home), icon: <Trash2 size={15} /> },
      ],
    },
  ];
}
