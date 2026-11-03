import { describe, expect, it, vi } from 'vitest';

import { DocumentStore } from '../../shared/data/DocumentStore';
import { FakeIo } from '../../shared/data/fake-io';
import { VaultIndex } from '../../shared/data/VaultIndex';

import { beforeMove, linkUpdateMessage, updateLinks } from './updateLinks';

const ROOT = '/v';

async function engine(tree: Record<string, string>) {
  const io = new FakeIo({ '/v/.obsidian/app.json': '{}', ...tree });
  const index = new VaultIndex(ROOT, io);
  const store = new DocumentStore(ROOT, io, {
    onRead: (rel, text, entry) => index.ingest(rel, text, entry),
  });
  index.start();
  await index.whenListed();
  // Fully read, so the notes that don't link there are ruled out without being opened.
  await vi.waitFor(() =>
    expect(index.getSnapshot().facts.size).toBe(
      Object.keys(tree).filter((p) => p.endsWith('.md')).length,
    ),
  );
  return { root: ROOT, io, index, store };
}

/** What the move itself does: the file goes, as ops.ts does it through the real filesystem. */
function moveFile(io: FakeIo, from: string, to: string) {
  const text = io.text(from);
  if (text === undefined) throw new Error(from);
  io.remove(from);
  io.put(to, text);
}

describe('updateLinks', () => {
  it('rewrites each note that links to the moved one, and says how many', async () => {
    const vault = await engine({
      '/v/Old.md': 'I am the note',
      '/v/A.md': 'See [[Old]] and [[Old#Top|there]]',
      '/v/B.md': '[t](Old.md)',
      '/v/C.md': 'Nothing here, only [[A]]',
    });
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Old.md', '/v/New.md');
    vault.io.reads.length = 0;

    const result = await updateLinks(vault, prior, { from: 'Old.md', to: 'New.md' });

    expect(result).toEqual({ changed: 2, failed: [] });
    expect(vault.io.text('/v/A.md')).toBe('See [[New]] and [[New#Top|there]]');
    expect(vault.io.text('/v/B.md')).toBe('[t](New.md)');
    expect(vault.io.text('/v/C.md')).toBe('Nothing here, only [[A]]');
    expect(vault.io.reads).not.toContain('/v/C.md');
  });

  it('goes through the store for an open note, keeping unsaved typing', async () => {
    const vault = await engine({ '/v/Old.md': 'x', '/v/Open.md': '[[Old]]' });
    await vault.store.open('Open.md');
    vault.store.edit('Open.md', '[[Old]] and more');
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Old.md', '/v/New.md');

    await updateLinks(vault, prior, { from: 'Old.md', to: 'New.md' });

    expect(vault.store.get('Open.md').text).toBe('[[New]] and more');
    expect(vault.store.get('Open.md').dirty).toBe(false);
    expect(vault.io.text('/v/Open.md')).toBe('[[New]] and more');
  });

  it('keeps a note’s line ends and byte order mark', async () => {
    const vault = await engine({ '/v/Old.md': 'x', '/v/W.md': '\uFEFFline\r\n[[Old]]\r\n' });
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Old.md', '/v/New.md');
    await updateLinks(vault, prior, { from: 'Old.md', to: 'New.md' });
    expect(vault.io.text('/v/W.md')).toBe('\uFEFFline\r\n[[New]]\r\n');
  });

  it('fixes the relative links of the note that moved, in its new place', async () => {
    const vault = await engine({ '/v/Other.md': 'x', '/v/Sub/Me.md': '[[../Other]]' });
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Sub/Me.md', '/v/Me.md');
    const result = await updateLinks(vault, prior, { from: 'Sub/Me.md', to: 'Me.md' });
    expect(result.changed).toBe(1);
    expect(vault.io.text('/v/Me.md')).toBe('[[./Other]]');
  });

  it('finds ordinary image links when a picture moves, which facts don’t list', async () => {
    const vault = await engine({ '/v/Pic.png': 'bytes', '/v/N.md': '![a](Pic.png)' });
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Pic.png', '/v/Art.png');
    await updateLinks(vault, prior, { from: 'Pic.png', to: 'Art.png' });
    expect(vault.io.text('/v/N.md')).toBe('![a](Art.png)');
  });

  it('only counts when told not to write', async () => {
    const vault = await engine({ '/v/Old.md': 'x', '/v/A.md': '[[Old]]' });
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Old.md', '/v/New.md');
    const result = await updateLinks(vault, prior, { from: 'Old.md', to: 'New.md' }, false);
    expect(result.changed).toBe(1);
    expect(vault.io.text('/v/A.md')).toBe('[[Old]]');
  });

  it('carries on past a note it can’t write, and names it', async () => {
    const vault = await engine({ '/v/Old.md': 'x', '/v/A.md': '[[Old]]', '/v/B.md': '[[Old]]' });
    const prior = beforeMove(vault.index);
    moveFile(vault.io, '/v/Old.md', '/v/New.md');
    vault.io.failReads.add('/v/A.md');
    const result = await updateLinks(vault, prior, { from: 'Old.md', to: 'New.md' });
    expect(result).toEqual({ changed: 1, failed: ['A.md'] });
    expect(vault.io.text('/v/B.md')).toBe('[[New]]');
  });
});

describe('linkUpdateMessage', () => {
  it('says how many notes changed, and nothing if none did', () => {
    expect(linkUpdateMessage({ changed: 0, failed: [] }, true)).toBeNull();
    expect(linkUpdateMessage({ changed: 1, failed: [] }, true)?.title).toBe(
      'Updated links in 1 note',
    );
    expect(linkUpdateMessage({ changed: 3, failed: [] }, true)?.title).toBe(
      'Updated links in 3 notes',
    );
  });

  it('owns up to what a vault set not to update has left behind', () => {
    expect(linkUpdateMessage({ changed: 1, failed: [] }, false)?.title).toBe(
      '1 note still links to the old name',
    );
    expect(linkUpdateMessage({ changed: 2, failed: [] }, false)?.title).toBe(
      '2 notes still link to the old name',
    );
  });

  it('names the notes it couldn’t change, within reason', () => {
    const failed = ['a.md', 'b.md', 'c.md', 'd.md', 'e.md'];
    expect(linkUpdateMessage({ changed: 2, failed }, true)).toEqual({
      title: 'Couldn’t update links in 5 notes',
      body: 'a, b, c and 2 more',
    });
  });
});
