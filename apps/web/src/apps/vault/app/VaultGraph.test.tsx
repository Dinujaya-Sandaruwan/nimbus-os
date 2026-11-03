import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GraphGroup } from '../features/graph/colours';
import { FakeIo } from '../shared/data/fake-io';
import { VaultIndex } from '../shared/data/VaultIndex';
import { buildLinkGraph } from '../shared/links';

import type { Engine } from './useEngine';
import { VaultGraph } from './VaultGraph';

let seen: readonly GraphGroup[] = [];
let matcherFor: (query: string) => ((rel: string) => boolean) | null = () => null;

vi.mock('../features/graph/GraphView', () => ({
  GraphView: ({
    groups,
    matcherFor: given,
  }: {
    groups: readonly GraphGroup[];
    matcherFor: typeof matcherFor;
  }) => {
    seen = groups;
    matcherFor = given;
    return <p>{groups.length} groups</p>;
  },
}));

afterEach(cleanup);

const GRAPH_SETTINGS = JSON.stringify({
  colorGroups: [
    { query: 'path:Work', color: { a: 1, rgb: 0xff0000 } },
    { query: 'tag:#idea', color: { a: 0.5, rgb: 0x00ff00 } },
    { query: 'needle', color: { a: 1, rgb: 0x0000ff } },
  ],
});

async function setup(tree: Record<string, string>) {
  const io = new FakeIo(tree);
  const index = new VaultIndex('/v', io);
  index.start();
  await waitFor(() => expect(index.getSnapshot().status).toBe('ready'));
  const engine = { root: '/v', io, index } as unknown as Engine;
  render(
    <VaultGraph
      engine={engine}
      files={new Map()}
      links={buildLinkGraph([], new Map())}
      activeRel={null}
      reading={false}
      nav={{ open: vi.fn(), follow: vi.fn(), search: vi.fn() }}
    />,
  );
}

describe('VaultGraph', () => {
  it('turns the vault’s colour groups into questions about notes', async () => {
    await setup({
      '/v/.obsidian/graph.json': GRAPH_SETTINGS,
      '/v/Work/a.md': 'plain',
      '/v/b.md': '#idea',
      '/v/c.md': 'a needle here',
      '/v/d.md': 'plain',
    });
    await screen.findByText('3 groups');
    const [path, tag, word] = seen;
    expect(path?.color).toBe('#ff0000');
    expect(path?.matches('Work/a.md')).toBe(true);
    expect(path?.matches('b.md')).toBe(false);
    await waitFor(() => expect(tag?.matches('b.md')).toBe(true));
    expect(word?.matches('c.md')).toBe(true);
    expect(word?.matches('d.md')).toBe(false);
  });

  it('colours by folder alone in a vault with no settings for it', async () => {
    await setup({ '/v/a.md': 'plain' });
    expect(await screen.findByText('0 groups')).toBeInTheDocument();
  });

  it('answers the filter box with the search box’s own language', async () => {
    await setup({ '/v/Work/a.md': 'plain', '/v/b.md': 'plain' });
    await screen.findByText('0 groups');
    expect(matcherFor('   ')).toBeNull();
    const notWork = matcherFor('plain -path:Work');
    expect(notWork?.('b.md')).toBe(true);
    expect(notWork?.('Work/a.md')).toBe(false);
  });
});
