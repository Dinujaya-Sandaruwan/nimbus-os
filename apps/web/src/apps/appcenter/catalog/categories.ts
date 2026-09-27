import {
  Briefcase,
  Clapperboard,
  Code2,
  Cpu,
  FlaskConical,
  FolderOpen,
  Gamepad2,
  Globe,
  GraduationCap,
  Palette,
  PenLine,
  Wrench,
} from 'lucide-react';

import type { Category } from './types';

export const CATEGORIES: Category[] = [
  {
    id: 'developer',
    title: 'Developer Tools',
    description: 'Languages, IDEs and version control',
    icon: Code2,
    hue: 222,
  },
  {
    id: 'editors',
    title: 'Editors',
    description: 'Text editors for the desktop and terminal',
    icon: PenLine,
    hue: 268,
  },
  {
    id: 'utilities',
    title: 'Utilities',
    description: 'Calculators, clocks, passwords and more',
    icon: Wrench,
    hue: 30,
  },
  {
    id: 'files',
    title: 'Files',
    description: 'File managers and archivers',
    icon: FolderOpen,
    hue: 50,
  },
  {
    id: 'internet',
    title: 'Internet',
    description: 'Browsers, mail, chat and downloads',
    icon: Globe,
    hue: 190,
  },
  {
    id: 'games',
    title: 'Games',
    description: 'Puzzles, arcade, strategy and toys',
    icon: Gamepad2,
    hue: 330,
  },
  {
    id: 'multimedia',
    title: 'Multimedia',
    description: 'Music, video and podcasts',
    icon: Clapperboard,
    hue: 0,
  },
  {
    id: 'graphics',
    title: 'Graphics & Photos',
    description: 'Paint, draw and view pictures',
    icon: Palette,
    hue: 300,
  },
  {
    id: 'office',
    title: 'Productivity',
    description: 'Documents, notes, calendars and money',
    icon: Briefcase,
    hue: 110,
  },
  {
    id: 'education',
    title: 'Education',
    description: 'Learning and practice for all ages',
    icon: GraduationCap,
    hue: 75,
  },
  {
    id: 'science',
    title: 'Science & Math',
    description: 'Calculators, plotting and analysis',
    icon: FlaskConical,
    hue: 150,
  },
  {
    id: 'system',
    title: 'System',
    description: 'Monitors, disks and terminals',
    icon: Cpu,
    hue: 250,
  },
];

export function categoryById(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
