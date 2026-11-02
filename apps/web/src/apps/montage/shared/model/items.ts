/** Adding items to the project, and naming them so siblings don't clash. */
import type { Id, Project, ProjectItem } from './types';

/** `base`, or `base 2`, `base 3`… whichever no sibling in the bin uses yet. */
export function uniqueName(project: Project, base: string, binId: Id | null): string {
  const taken = new Set(
    Object.values(project.items)
      .filter((item) => item.binId === binId)
      .map((item) => item.name),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const name = `${base} ${String(n)}`;
    if (!taken.has(name)) return name;
  }
}

export function addItems(project: Project, items: ProjectItem[]): Project {
  if (!items.length) return project;
  const added = Object.fromEntries(items.map((item) => [item.id, item]));
  return { ...project, items: { ...project.items, ...added } };
}
