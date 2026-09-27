/**
 * The curated side of App Center: categories and well-known packages with
 * friendlier names. Everything else in the repositories is still reachable
 * through search; entries missing from the configured repositories are
 * simply not shown.
 */
import { DEVELOPER } from './developer';
import { EDITORS } from './editors';
import { EDUCATION } from './education';
import { FILES } from './files';
import { GAMES } from './games';
import { GRAPHICS } from './graphics';
import { INTERNET } from './internet';
import { MULTIMEDIA } from './multimedia';
import { OFFICE } from './office';
import { SCIENCE } from './science';
import { SYSTEM } from './system';
import { UTILITIES } from './utilities';
import type { CatalogEntry } from './types';

export { CATEGORIES, categoryById } from './categories';
export { FEATURED } from './featured';
export type { CatalogEntry, Category, CategoryId } from './types';

export const CATALOG: CatalogEntry[] = [
  ...DEVELOPER,
  ...EDITORS,
  ...UTILITIES,
  ...FILES,
  ...INTERNET,
  ...GAMES,
  ...MULTIMEDIA,
  ...GRAPHICS,
  ...OFFICE,
  ...EDUCATION,
  ...SCIENCE,
  ...SYSTEM,
];

const byName = new Map(CATALOG.map((item) => [item.name, item]));

export function catalogEntry(name: string): CatalogEntry | undefined {
  return byName.get(name);
}
