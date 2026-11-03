import { afterEach, describe, expect, it } from 'vitest';

import { useNotificationsStore } from '@/stores/notifications';

import { DocumentStore } from '../../shared/data/DocumentStore';
import { FakeIo } from '../../shared/data/fake-io';
import { VaultIndex } from '../../shared/data/VaultIndex';
import { Resolver } from '../../shared/resolve';

import { linkMention, type MentionPlace } from './linkMention';

function setup(tree: Record<string, string>) {
  const io = new FakeIo(tree);
  const index = new VaultIndex('/v', io);
  const store = new DocumentStore('/v', io);
  return { io, vault: { root: '/v', io, index, store } };
}

const place = (more: Partial<MentionPlace> = {}): MentionPlace => ({
  from: 'Other.md',
  line: 1,
  start: 3,
  end: 7,
  written: 'plan',
  ...more,
});

afterEach(() => {
  useNotificationsStore.setState({ items: [], banners: [] });
});

describe('linkMention', () => {
  it('links the words, keeping how they were written', async () => {
    const { io, vault } = setup({ '/v/Plan.md': '', '/v/Other.md': 'x\nmy plan here' });
    await linkMention(vault, new Resolver(['Plan.md', 'Other.md']), 'Plan.md', place());
    expect(io.text('/v/Other.md')).toBe('x\nmy [[Plan|plan]] here');
  });

  it('needs no alias when the words are the name', async () => {
    const { io, vault } = setup({ '/v/Plan.md': '', '/v/Other.md': 'x\nmy Plan here' });
    await linkMention(
      vault,
      new Resolver(['Plan.md', 'Other.md']),
      'Plan.md',
      place({ written: 'Plan' }),
    );
    expect(io.text('/v/Other.md')).toBe('x\nmy [[Plan]] here');
  });

  it('spells out the path when another note has the same name', async () => {
    const { io, vault } = setup({
      '/v/A/Plan.md': '',
      '/v/Plan.md': '',
      '/v/Other.md': 'x\nmy plan',
    });
    await linkMention(
      vault,
      new Resolver(['Plan.md', 'A/Plan.md', 'Other.md']),
      'A/Plan.md',
      place(),
    );
    expect(io.text('/v/Other.md')).toBe('x\nmy [[A/Plan|plan]]');
  });

  it('leaves a note that’s moved on, and says so', async () => {
    const { io, vault } = setup({ '/v/Plan.md': '', '/v/Other.md': 'x\nchanged entirely' });
    await linkMention(vault, new Resolver(['Plan.md', 'Other.md']), 'Plan.md', place());
    expect(io.text('/v/Other.md')).toBe('x\nchanged entirely');
    expect(useNotificationsStore.getState().items).toHaveLength(1);
  });
});
