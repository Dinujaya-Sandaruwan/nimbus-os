import type { LucideIcon } from 'lucide-react';

export type CategoryId =
  | 'developer'
  | 'editors'
  | 'utilities'
  | 'files'
  | 'internet'
  | 'games'
  | 'multimedia'
  | 'graphics'
  | 'office'
  | 'education'
  | 'science'
  | 'system';

export interface Category {
  id: CategoryId;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Hue for the category's artwork. */
  hue: number;
}

export interface CatalogEntry {
  /** The apk package name. */
  name: string;
  title: string;
  summary: string;
  category: CategoryId;
  icon: LucideIcon;
  /** What to run in Terminal to open it, when it is not the package name. */
  command?: string;
}

/** Makes the entries of one category: `app(name, title, summary, icon, command?)`. */
export function entriesIn(category: CategoryId) {
  return (
    name: string,
    title: string,
    summary: string,
    icon: LucideIcon,
    command?: string,
  ): CatalogEntry => ({ name, title, summary, category, icon, command });
}
