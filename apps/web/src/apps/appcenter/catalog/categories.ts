import {
  Clapperboard,
  Code2,
  Cpu,
  FlaskConical,
  Gamepad2,
  Globe,
  PenLine,
  Wrench,
} from 'lucide-react';

import type { Category } from './types';

export const CATEGORIES: Category[] = [
  {
    id: 'developer',
    title: 'Developer Tools',
    description: 'Languages, compilers and version control',
    icon: Code2,
    hue: 222,
  },
  {
    id: 'editors',
    title: 'Editors',
    description: 'Text editors for the terminal',
    icon: PenLine,
    hue: 268,
  },
  {
    id: 'utilities',
    title: 'Utilities',
    description: 'Small tools that make the shell nicer',
    icon: Wrench,
    hue: 30,
  },
  {
    id: 'internet',
    title: 'Internet',
    description: 'Browsers, chat and downloads',
    icon: Globe,
    hue: 190,
  },
  { id: 'games', title: 'Games', description: 'Fun in the terminal', icon: Gamepad2, hue: 330 },
  {
    id: 'multimedia',
    title: 'Multimedia',
    description: 'Audio, video and images',
    icon: Clapperboard,
    hue: 0,
  },
  {
    id: 'science',
    title: 'Science & Math',
    description: 'Calculators, plotting and analysis',
    icon: FlaskConical,
    hue: 150,
  },
  { id: 'system', title: 'System', description: 'Monitoring and diagnostics', icon: Cpu, hue: 250 },
];

export function categoryById(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
