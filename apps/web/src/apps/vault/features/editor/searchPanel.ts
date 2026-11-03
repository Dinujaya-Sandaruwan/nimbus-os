import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  search,
  SearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import type { EditorState, Extension } from '@codemirror/state';
import { EditorView, runScopeHandlers, type Panel, type ViewUpdate } from '@codemirror/view';

const COUNT_CAP = 999;

export interface MatchCount {
  total: number;
  capped: boolean;
  /** Which match is selected, from 1; null if the selection isn't on one. */
  current: number | null;
}

/** How many times the query appears, giving up at a number nobody would read anyway. */
export function countMatches(state: EditorState, query: SearchQuery): MatchCount {
  const none = { total: 0, capped: false, current: null };
  if (!query.valid) return none;
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  let total = 0;
  let current: number | null = null;
  for (let next = cursor.next(); !next.done; next = cursor.next()) {
    total++;
    if (next.value.from === from && next.value.to === to) current = total;
    if (total > COUNT_CAP) return { total: COUNT_CAP, capped: true, current };
  }
  return { total, capped: false, current };
}

export function countLabel(query: SearchQuery, { total, capped, current }: MatchCount): string {
  if (!query.search) return '';
  if (total === 0) return 'No matches';
  const shown = capped ? `${COUNT_CAP}+` : String(total);
  return current === null ? shown : `${current} of ${shown}`;
}

const ICONS = {
  up: 'M3.5 9.5 8 5l4.5 4.5',
  down: 'M3.5 6.5 8 11l4.5-4.5',
  close: 'M4 4l8 8M12 4l-8 8',
};

function iconButton(label: string, icon: keyof typeof ICONS, onClick: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cm-vFindButton';
  button.setAttribute('aria-label', label);
  button.title = label;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[icon]);
  svg.append(path);
  button.append(svg);
  button.addEventListener('click', onClick);
  // The typing stays in the field while stepping through matches.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  return button;
}

function findPanel(view: EditorView): Panel {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'cm-vFindInput';
  input.placeholder = 'Find in note';
  input.setAttribute('aria-label', 'Find in note');
  input.spellcheck = false;
  // How CM's own commands find the field to focus when Cmd+F is pressed again.
  input.setAttribute('main-field', 'true');

  const count = document.createElement('span');
  count.className = 'cm-vFindCount';
  count.setAttribute('role', 'status');

  const matchCase = document.createElement('button');
  matchCase.type = 'button';
  matchCase.className = 'cm-vFindButton cm-vFindCase';
  matchCase.textContent = 'Aa';
  matchCase.title = 'Match case';
  matchCase.setAttribute('aria-label', 'Match case');
  matchCase.addEventListener('mousedown', (event) => event.preventDefault());

  let shown = getSearchQuery(view.state);
  // Where the caret was, so each letter typed looks from there and not from the last match.
  let anchor = view.state.selection.main.from;

  const refresh = (state: EditorState) => {
    count.textContent = countLabel(shown, countMatches(state, shown));
    count.classList.toggle(
      'cm-vFindNone',
      Boolean(shown.search) && count.textContent === 'No matches',
    );
  };

  /** Type and the first match comes into view, as the eye expects of a find box. */
  const applyQuery = (spec: { search: string; caseSensitive: boolean }) => {
    const query = new SearchQuery({ ...spec, literal: true });
    let found: { from: number; to: number } | null = null;
    if (query.valid) {
      const after = query.getCursor(view.state, anchor).next();
      const first = after.done ? query.getCursor(view.state).next() : after;
      if (!first.done) found = first.value;
    }
    view.dispatch({
      effects: [
        setSearchQuery.of(query),
        ...(found ? [EditorView.scrollIntoView(found.from, { y: 'center' })] : []),
      ],
      ...(found ? { selection: { anchor: found.from, head: found.to } } : {}),
    });
  };

  const step = (command: typeof findNext) => {
    command(view);
    anchor = view.state.selection.main.from;
  };

  input.addEventListener('input', () => {
    applyQuery({ search: input.value, caseSensitive: shown.caseSensitive });
  });
  matchCase.addEventListener('click', () => {
    applyQuery({ search: input.value, caseSensitive: !shown.caseSensitive });
  });

  const dom = document.createElement('div');
  dom.className = 'cm-vFind';
  dom.setAttribute('role', 'search');
  dom.append(
    input,
    count,
    matchCase,
    iconButton('Previous match', 'up', () => step(findPrevious)),
    iconButton('Next match', 'down', () => step(findNext)),
    iconButton('Close find', 'close', () => closeSearchPanel(view)),
  );
  dom.addEventListener('keydown', (event) => {
    if (runScopeHandlers(view, event, 'search-panel')) {
      event.preventDefault();
    } else if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      step(event.shiftKey ? findPrevious : findNext);
    }
  });

  const showQuery = () => {
    if (input.value !== shown.search) input.value = shown.search;
    matchCase.setAttribute('aria-pressed', String(shown.caseSensitive));
  };
  showQuery();
  refresh(view.state);

  return {
    dom,
    top: true,
    mount() {
      input.focus();
      input.select();
    },
    update(update: ViewUpdate) {
      const query = getSearchQuery(update.state);
      const changed = !query.eq(shown);
      if (changed) {
        shown = query;
        showQuery();
      }
      if (changed || update.docChanged || update.selectionSet) refresh(update.state);
    },
  };
}

export const findInNote: Extension = search({ top: true, createPanel: findPanel });
