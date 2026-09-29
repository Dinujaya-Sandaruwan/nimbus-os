/**
 * Word's Search box finds the ribbon's commands by name. They're read off
 * the ribbon itself, every tab rendered out of sight, so the list can't
 * drift from what the tabs hold: each labelled control, with the tab and
 * group it sits in and its ScreenTip.
 */

/** Marks a tab's controls when rendered for reading, with the tab's id and name. */
export const TAB_ATTRIBUTE = 'data-search-tab';
export const TAB_LABEL_ATTRIBUTE = 'data-search-label';

export interface SearchAction {
  label: string;
  /** The ribbon tab it's on, by id and by name. */
  tab: string;
  tabLabel: string;
  /** The group it's in, e.g. Font, or '' outside one. */
  group: string;
  /** Its shortcut as Word writes it, e.g. Ctrl+B, or ''. */
  keys: string;
  /** The ScreenTip's sentence under the name, or ''. */
  tip: string;
}

const CONTROLS = 'button[aria-label], input[aria-label], select[aria-label]';

/** A split button's arrow, which opens what its button's name already finds. */
const isArrow = (control: Element) => {
  const parent = control.parentElement;
  return !!parent?.hasAttribute('data-split') && parent.firstElementChild !== control;
};

/** A ScreenTip's shortcut and sentence: "Bold (Ctrl+B)\nMake the text bold." */
function readTip(label: string, title: string): { keys: string; tip: string } {
  const [first = '', ...rest] = title.split('\n');
  const keys =
    first.startsWith(`${label} (`) && first.endsWith(')') ? first.slice(label.length + 2, -1) : '';
  return { keys, tip: rest.join(' ').trim() };
}

/** The commands in the tabs rendered under `root`, each once, in the ribbon's order. */
export function readActions(root: ParentNode): SearchAction[] {
  const actions: SearchAction[] = [];
  const seen = new Set<string>();
  for (const tab of root.querySelectorAll(`[${TAB_ATTRIBUTE}]`)) {
    const id = tab.getAttribute(TAB_ATTRIBUTE) ?? '';
    const tabLabel = tab.getAttribute(TAB_LABEL_ATTRIBUTE) ?? id;
    for (const control of tab.querySelectorAll(CONTROLS)) {
      const label = control.getAttribute('aria-label')?.trim() ?? '';
      if (!label || isArrow(control) || seen.has(label)) continue;
      seen.add(label);
      const group = control.closest('section[aria-label]')?.getAttribute('aria-label') ?? '';
      actions.push({
        label,
        tab: id,
        tabLabel,
        group,
        ...readTip(label, control.getAttribute('title') ?? ''),
      });
    }
  }
  return actions;
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

/** How well a command's name answers the search: lower is better, null for not at all. */
function rank(action: SearchAction, terms: string[], query: string): number | null {
  const label = action.label.toLowerCase();
  const haystack = [label, action.group, action.tabLabel, action.keys, action.tip]
    .join(' ')
    .toLowerCase();
  if (!terms.every((term) => haystack.includes(term))) return null;
  if (label === query) return 0;
  if (label.startsWith(query)) return 1;
  const labelWords = words(label);
  if (terms.every((term) => labelWords.some((word) => word.startsWith(term)))) return 2;
  if (terms.every((term) => label.includes(term))) return 3;
  return 4;
}

/** The commands a search finds, best first and otherwise in the ribbon's order. */
export function searchActions(
  actions: readonly SearchAction[],
  query: string,
  limit = 7,
): SearchAction[] {
  const terms = words(query);
  if (!terms.length) return [];
  const text = terms.join(' ');
  return actions
    .map((action) => ({ action, rank: rank(action, terms, text) }))
    .filter((entry): entry is { action: SearchAction; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((entry) => entry.action);
}
