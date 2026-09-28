/** The Podcasts window's sections, in sidebar order. */
import {
  Bookmark,
  CircleArrowDown,
  Compass,
  History,
  House,
  LibraryBig,
  ListMusic,
  Settings,
  type LucideIcon,
} from 'lucide-react';

import type { Section } from './navigation';

export const SECTIONS: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'subscriptions', label: 'Subscriptions', icon: LibraryBig },
  { id: 'queue', label: 'Up Next', icon: ListMusic },
  { id: 'downloads', label: 'Downloads', icon: CircleArrowDown },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];
