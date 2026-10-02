import { describe, expect, it } from 'vitest';

import { readActions, searchActions, type SearchAction } from './actions';

function ribbon(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

const action = (label: string, extra: Partial<SearchAction> = {}): SearchAction => ({
  label,
  tab: 'home',
  tabLabel: 'Home',
  group: '',
  keys: '',
  tip: '',
  ...extra,
});

describe('readActions', () => {
  it('reads each control with its tab, group and ScreenTip', () => {
    const root = ribbon(`
      <div data-search-tab="home" data-search-label="Home">
        <section aria-label="Font">
          <button aria-label="Bold" title="Bold (Ctrl+B)&#10;Make the text bold."></button>
          <input aria-label="Font Size" title="Font Size">
          <div data-split><button aria-label="Font Color"></button><button aria-label="Font Color options"></button></div>
        </section>
      </div>
      <div data-search-tab="review" data-search-label="Review">
        <section aria-label="Comments"><button aria-label="New Comment"></button></section>
      </div>
      <div data-search-tab="insert" data-search-label="Insert">
        <section aria-label="Comments"><button aria-label="New Comment"></button></section>
      </div>`);
    expect(readActions(root)).toEqual([
      action('Bold', { group: 'Font', keys: 'Ctrl+B', tip: 'Make the text bold.' }),
      action('Font Size', { group: 'Font' }),
      action('Font Color', { group: 'Font' }),
      action('New Comment', { tab: 'review', tabLabel: 'Review', group: 'Comments' }),
    ]);
  });
});

describe('searchActions', () => {
  const actions = [
    action('Line and Paragraph Spacing'),
    action('Table', { tab: 'insert', tabLabel: 'Insert', tip: 'Add a table to the document.' }),
    action('Insert Table of Contents'),
    action('Bold', { keys: 'Ctrl+B' }),
  ];

  it('puts names starting with the search first', () => {
    expect(searchActions(actions, 'table').map((found) => found.label)).toEqual([
      'Table',
      'Insert Table of Contents',
    ]);
  });

  it('finds every word, in the name or around it', () => {
    expect(searchActions(actions, 'add table').map((found) => found.label)).toEqual(['Table']);
    expect(searchActions(actions, 'ctrl+b').map((found) => found.label)).toEqual(['Bold']);
    expect(searchActions(actions, 'para spac').map((found) => found.label)).toEqual([
      'Line and Paragraph Spacing',
    ]);
  });

  it('finds nothing for an empty search', () => {
    expect(searchActions(actions, '  ')).toEqual([]);
  });
});
