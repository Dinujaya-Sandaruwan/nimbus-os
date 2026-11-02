import { describe, expect, it } from 'vitest';

import { searchHelp, type HelpTopic } from './help';

const topics: HelpTopic[] = [
  {
    title: 'Text',
    entries: [
      { label: 'Bold', keys: 'Mod-b' },
      { label: 'Italic', keys: 'Mod-i' },
    ],
  },
  {
    title: 'Pages',
    entries: [{ label: 'Page break', keys: 'Mod-Enter', text: 'Start a new page.' }],
  },
];

describe('searchHelp', () => {
  it('shows everything for an empty search', () => {
    expect(searchHelp(topics, '  ')).toEqual(topics);
  });

  it('finds entries by name, whatever the case', () => {
    expect(searchHelp(topics, 'BOLD')).toEqual([
      { title: 'Text', entries: [{ label: 'Bold', keys: 'Mod-b' }] },
    ]);
  });

  it('finds entries by their keys as Word writes them', () => {
    expect(searchHelp(topics, 'ctrl+i').map((topic) => topic.entries[0]?.label)).toEqual([
      'Italic',
    ]);
  });

  it('needs every word, looking in the tip and the topic too', () => {
    expect(searchHelp(topics, 'pages new')).toHaveLength(1);
    expect(searchHelp(topics, 'pages bold')).toEqual([]);
  });
});
