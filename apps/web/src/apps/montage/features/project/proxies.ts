/**
 * Which items Create Proxies works on, and attaching and detaching the
 * proxies it makes. A proxy belongs to a file, so every item playing that
 * file (its subclips too) gets it.
 */
import type { Id, MediaItem, Project } from '../../shared/model/types';

function mediaOf(project: Project, ids: readonly Id[]): MediaItem[] {
  return ids.flatMap((id) => {
    const item = project.items[id];
    return item?.kind === 'media' ? [item] : [];
  });
}

/** The video files among the items that a proxy can be made of, each once. */
export function proxyFiles(project: Project, ids: readonly Id[]): string[] {
  const files = mediaOf(project, ids)
    .filter((item) => item.info.hasVideo && !item.info.still)
    .map((item) => item.path);
  return [...new Set(files)];
}

/** Whether any of the items has a proxy to detach. */
export function hasProxies(project: Project, ids: readonly Id[]): boolean {
  return mediaOf(project, ids).some((item) => item.proxy);
}

function withProxy(project: Project, paths: ReadonlySet<string>, proxy?: string): Project {
  let changed = false;
  const items = { ...project.items };
  for (const item of Object.values(project.items)) {
    if (item.kind !== 'media' || !paths.has(item.path) || item.proxy === proxy) continue;
    const next: MediaItem = { ...item, proxy };
    if (!proxy) delete next.proxy;
    items[item.id] = next;
    changed = true;
  }
  return changed ? { ...project, items } : project;
}

/** Attaches `proxy` to every item playing the file at `path`. */
export function attachProxy(project: Project, path: string, proxy: string): Project {
  return withProxy(project, new Set([path]), proxy);
}

/** Detaches the proxies of the items' files, so they play from the files themselves again. */
export function detachProxies(project: Project, ids: readonly Id[]): Project {
  return withProxy(project, new Set(mediaOf(project, ids).map((item) => item.path)));
}
