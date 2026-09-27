/**
 * The Filter menu: every filter by group, and Last Filter (Ctrl+F) to run
 * the previous one again with the same settings.
 */
import {
  FILTER_GROUPS,
  FILTERS,
  findFilter,
  runFilter,
  type FilterValues,
} from '../engine/filters';
import type { Studio } from '../state/store';
import type { ToolApi } from '../tools/types';
import { applyToTarget } from './pixels';
import type { StudioEntry, StudioMenu } from './shortcuts';

/** Runs a filter over the layer (or mask) inside the selection, and remembers it. */
export function applyFilter(api: ToolApi, id: string, values: FilterValues): void {
  const filter = findFilter(id);
  if (!filter) return;
  const { foreground, background, set } = api.store.getState();
  const seed = Math.floor(Math.random() * 2 ** 31);
  applyToTarget(api, filter.name, (p) =>
    runFilter(id, p, values, { foreground, background, seed }),
  );
  set({ lastFilter: { id, values } });
}

/** Filters with nothing to set run at once; the rest open their dialog. */
export function pickFilter(api: ToolApi, id: string): void {
  const filter = findFilter(id);
  if (!filter) return;
  if (filter.params.length === 0) applyFilter(api, id, {});
  else api.store.getState().set({ dialog: { kind: 'filter', id } });
}

export function filterMenu(api: ToolApi, state: Studio): StudioMenu {
  const last = state.lastFilter ? findFilter(state.lastFilter.id) : undefined;
  const groups: StudioEntry[] = FILTER_GROUPS.map((group) => ({
    label: group,
    submenu: FILTERS.filter((f) => f.group === group).map((f) => ({
      label: f.params.length > 0 ? `${f.name}…` : f.name,
      onSelect: () => pickFilter(api, f.id),
    })),
  }));
  return {
    label: 'Filter',
    entries: [
      {
        label: last ? `Last Filter (${last.name})` : 'Last Filter',
        keys: ['Ctrl+F'],
        disabled: !last,
        onSelect: () => {
          const again = api.store.getState().lastFilter;
          if (again) applyFilter(api, again.id, again.values);
        },
      },
      {
        label: last && last.params.length > 0 ? `${last.name}…` : 'Last Filter Settings…',
        keys: ['Ctrl+Alt+F'],
        disabled: !last || last.params.length === 0,
        onSelect: () => last && state.set({ dialog: { kind: 'filter', id: last.id } }),
      },
      { type: 'separator' },
      ...groups,
    ],
  };
}
