/** Where a PDF's links and outline entries lead. */
import type { PDFDocumentProxy } from '@/lib/pdf';

export interface PdfTarget {
  page: number;
  /** How far down the page, from 0 to 1. */
  y: number;
}

export interface OutlineEntry {
  id: string;
  label: string;
  depth: number;
  target: PdfTarget | null;
}

type RefLike = Parameters<PDFDocumentProxy['getPageIndex']>[0];

/** The point an explicit destination names, in the page's own units, if it names one. */
export function destPoint(explicit: readonly unknown[]): { x: number; y: number } | null {
  const fit = explicit[1];
  const name = typeof fit === 'object' && fit !== null ? (fit as { name?: unknown }).name : null;
  const number = (at: number) => {
    const value = explicit[at];
    return typeof value === 'number' ? value : null;
  };
  switch (name) {
    case 'XYZ': {
      const y = number(3);
      return y === null ? null : { x: number(2) ?? 0, y };
    }
    case 'FitH':
    case 'FitBH': {
      const y = number(2);
      return y === null ? null : { x: 0, y };
    }
    case 'FitR': {
      const y = number(5);
      return y === null ? null : { x: number(2) ?? 0, y };
    }
    default:
      return null;
  }
}

export async function resolveDest(doc: PDFDocumentProxy, dest: unknown): Promise<PdfTarget | null> {
  try {
    const explicit: unknown = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(explicit)) return null;
    const list = explicit as unknown[];
    const ref = list[0];
    const index = typeof ref === 'number' ? ref : await doc.getPageIndex(ref as RefLike);
    const point = destPoint(list);
    if (!point) return { page: index + 1, y: 0 };
    const viewport = (await doc.getPage(index + 1)).getViewport({ scale: 1 });
    const [, down] = viewport.convertToViewportPoint(point.x, point.y) as [number, number];
    return { page: index + 1, y: Math.max(0, Math.min(1, down / viewport.height)) };
  } catch {
    return null;
  }
}

interface OutlineNode {
  title: string;
  dest: unknown;
  items?: OutlineNode[];
}

export function flattenOutline(nodes: OutlineNode[]): { label: string; depth: number; dest: unknown }[] {
  const flat: { label: string; depth: number; dest: unknown }[] = [];
  const walk = (list: OutlineNode[], depth: number) => {
    for (const node of list) {
      const label = node.title.replace(/\s+/g, ' ').trim();
      if (label) flat.push({ label, depth, dest: node.dest });
      if (node.items?.length) walk(node.items, depth + 1);
    }
  };
  walk(nodes, 0);
  return flat;
}

export async function loadOutline(doc: PDFDocumentProxy): Promise<OutlineEntry[]> {
  const outline = (await doc.getOutline().catch(() => null)) as OutlineNode[] | null;
  if (!outline) return [];
  const entries: OutlineEntry[] = [];
  for (const [index, item] of flattenOutline(outline).entries()) {
    entries.push({
      id: `o${String(index)}`,
      label: item.label,
      depth: item.depth,
      target: await resolveDest(doc, item.dest),
    });
  }
  return entries;
}

/** The last entry at or before a page. */
export function sectionAt(entries: OutlineEntry[], page: number): OutlineEntry | null {
  let found: OutlineEntry | null = null;
  for (const entry of entries) {
    if (entry.target && entry.target.page <= page) found = entry;
  }
  return found;
}
