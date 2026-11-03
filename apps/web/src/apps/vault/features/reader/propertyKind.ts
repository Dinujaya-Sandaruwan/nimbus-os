import type { Frontmatter } from '../../shared/markdown/frontmatter';

type Property = Frontmatter['properties'][number];

export type PropertyKind = 'fixed' | 'list' | 'checkbox' | 'number' | 'date' | 'text';

export const isTagKey = (key: string) => /^tags?$/i.test(key);
export const isAliasKey = (key: string) => /^alias(es)?$/i.test(key);

/** How a property is shown and edited, told from what it holds, as Obsidian does before it knows. */
export function kindOf({ key, value, complex }: Property): PropertyKind {
  if (complex) return 'fixed';
  if (Array.isArray(value) || isTagKey(key) || isAliasKey(key)) return 'list';
  if (value === null) return 'text';
  if (/^(true|false)$/i.test(value)) return 'checkbox';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date';
  if (/^-?\d+(\.\d+)?$/.test(value)) return 'number';
  return 'text';
}

/** A property as separate items. Tags may be written "a, b" or "a b" and are the same tags. */
export function itemsOf({ key, value }: Property): string[] {
  if (value === null) return [];
  if (typeof value !== 'string') return value;
  return isTagKey(key) ? value.split(/[\s,]+/).filter(Boolean) : [value];
}

/** What typed into a list's box adds to it, leaving out what it already has. */
export function itemsToAdd(key: string, typed: string, items: readonly string[]): string[] {
  const tag = isTagKey(key);
  const added = tag ? typed.split(/[\s,]+/).map((item) => item.replace(/^#/, '')) : [typed.trim()];
  const known = new Set(items.map((item) => item.replace(/^#/, '').toLowerCase()));
  const out: string[] = [];
  for (const item of added) {
    const name = item.toLowerCase();
    if (item && !known.has(name)) {
      known.add(name);
      out.push(item);
    }
  }
  return out;
}
