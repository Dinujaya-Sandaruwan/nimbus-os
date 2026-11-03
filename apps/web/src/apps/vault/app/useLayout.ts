import { useCallback, useEffect, useRef, useState } from 'react';

import type { LinksTab } from '../features/links/LinksPanel';
import { SEARCH_SORTS, type SearchSort } from '../features/search/sort';
import { TAG_SORTS, type TagSort } from '../features/tags/model';
import { TREE_SORTS, type TreeSort } from '../features/tree/model';

import { loadStored, saveStored } from './storage';

export type LeftPanel = 'files' | 'search' | 'tags';

export interface Layout {
  leftOpen: boolean;
  rightOpen: boolean;
  leftPanel: LeftPanel;
  rightTab: LinksTab;
  leftWidth: number;
  rightWidth: number;
  treeSort: TreeSort;
  expanded: readonly string[];
  searchSort: SearchSort;
  tagSort: TagSort;
  tagsOpen: readonly string[];
  recents: readonly string[];
  /** Commands run lately, latest first. */
  recentCommands: readonly string[];
}

export const PANEL_LIMITS = {
  left: { min: 180, max: 480, initial: 264 },
  right: { min: 200, max: 480, initial: 272 },
};

const DEFAULTS: Layout = {
  leftOpen: true,
  rightOpen: true,
  leftPanel: 'files',
  rightTab: 'backlinks',
  leftWidth: PANEL_LIMITS.left.initial,
  rightWidth: PANEL_LIMITS.right.initial,
  treeSort: 'name-asc',
  expanded: [],
  searchSort: 'name-asc',
  tagSort: 'name-asc',
  tagsOpen: [],
  recents: [],
  recentCommands: [],
};

const RECENTS_KEPT = 30;

const strings = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : null;

const widthWithin = (value: unknown, { min, max, initial }: typeof PANEL_LIMITS.left) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : initial;

/** Takes what was remembered, trusting nothing about its shape. */
export function readLayout(stored: unknown): Layout {
  if (typeof stored !== 'object' || stored === null) return DEFAULTS;
  const raw = stored as Record<string, unknown>;
  const leftPanel = raw.leftPanel;
  const rightTab = raw.rightTab;
  return {
    leftOpen: typeof raw.leftOpen === 'boolean' ? raw.leftOpen : DEFAULTS.leftOpen,
    rightOpen: typeof raw.rightOpen === 'boolean' ? raw.rightOpen : DEFAULTS.rightOpen,
    leftPanel:
      leftPanel === 'files' || leftPanel === 'search' || leftPanel === 'tags'
        ? leftPanel
        : DEFAULTS.leftPanel,
    rightTab:
      rightTab === 'backlinks' || rightTab === 'outgoing' || rightTab === 'outline'
        ? rightTab
        : DEFAULTS.rightTab,
    leftWidth: widthWithin(raw.leftWidth, PANEL_LIMITS.left),
    rightWidth: widthWithin(raw.rightWidth, PANEL_LIMITS.right),
    treeSort: TREE_SORTS.includes(raw.treeSort as TreeSort)
      ? (raw.treeSort as TreeSort)
      : DEFAULTS.treeSort,
    expanded: strings(raw.expanded) ?? DEFAULTS.expanded,
    searchSort: SEARCH_SORTS.includes(raw.searchSort as SearchSort)
      ? (raw.searchSort as SearchSort)
      : DEFAULTS.searchSort,
    tagSort: TAG_SORTS.includes(raw.tagSort as TagSort)
      ? (raw.tagSort as TagSort)
      : DEFAULTS.tagSort,
    tagsOpen: strings(raw.tagsOpen) ?? DEFAULTS.tagsOpen,
    recents: strings(raw.recents) ?? DEFAULTS.recents,
    recentCommands: strings(raw.recentCommands) ?? DEFAULTS.recentCommands,
  };
}

/** Puts a note or command at the front of the recent ones. */
export const withRecent = (recents: readonly string[], rel: string): string[] =>
  [rel, ...recents.filter((other) => other !== rel)].slice(0, RECENTS_KEPT);

/** How the window is arranged for a vault, remembered from one time to the next. */
export function useLayout(root: string) {
  const [layout, setLayout] = useState<Layout>(() => readLayout(loadStored(root, 'layout')));
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    saveStored(root, 'layout', layout);
  }, [root, layout]);

  const update = useCallback(
    (patch: Partial<Layout> | ((layout: Layout) => Partial<Layout>)) =>
      setLayout((current) => ({
        ...current,
        ...(typeof patch === 'function' ? patch(current) : patch),
      })),
    [],
  );

  return { layout, update };
}
