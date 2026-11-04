import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildLinkGraph } from '../../shared/links';
import { extractFacts } from '../../shared/markdown/facts';
import type { VaultFile } from '../../shared/types';

import { GraphView } from './GraphView';

afterEach(cleanup);

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
    },
  );
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
});

const TEXTS: Record<string, string> = {
  'a.md': '[[b]] [[ghost]]',
  'b.md': '[[c]]',
  'c.md': '[[d]]',
  'd.md': '',
};

const file = (rel: string): VaultFile => ({
  rel,
  name: rel,
  id: 1,
  size: 1,
  mtime: 0,
  isNote: true,
});

function setup(activeRel: string | null = 'a.md', reading = false, texts = TEXTS) {
  const facts = new Map(Object.entries(texts).map(([rel, text]) => [rel, extractFacts(text)]));
  const files = new Map(Object.keys(texts).map((rel) => [rel, file(rel)]));
  render(
    <GraphView
      files={files}
      links={buildLinkGraph(files.keys(), facts)}
      activeRel={activeRel}
      reading={reading}
      nav={{ open: vi.fn(), follow: vi.fn(), search: vi.fn() }}
    />,
  );
}

describe('GraphView', () => {
  it('describes what it shows to assistive tech', () => {
    setup();
    expect(screen.getByRole('img')).toHaveAccessibleName('Graph of 4 notes and 4 links');
  });

  it('narrows to the notes around the current one', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Around this note' }));
    expect(screen.getByRole('img')).toHaveAccessibleName('Graph of 3 notes and 3 links');
    expect(screen.getByRole('button', { name: 'Around this note' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('says why there is only one dot around a note with no links', () => {
    setup('lone.md', false, { 'lone.md': '', 'other.md': '' });
    expect(screen.queryByText(/on its own here/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Around this note' }));
    expect(screen.getByText(/“lone” has no links yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All notes' }));
    expect(screen.queryByText(/on its own here/)).toBeNull();
  });

  it('holds that back while links may still turn up', () => {
    setup('lone.md', true, { 'lone.md': '', 'other.md': '' });
    fireEvent.click(screen.getByRole('button', { name: 'Around this note' }));
    expect(screen.queryByText(/on its own here/)).toBeNull();
  });

  it('can’t narrow without a current note', () => {
    setup(null);
    expect(screen.getByRole('button', { name: 'Around this note' })).toBeDisabled();
  });

  it('says links are still being found while notes are read', () => {
    setup('a.md', true);
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent('still reading links');
  });

  it('filters to matching notes and says how many of them', async () => {
    setup();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter the graph' }), {
      target: { value: 'b' },
    });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1 of 4 notes'));
    expect(screen.queryByText(/No notes match/)).toBeNull();
  });

  it('says when a filter leaves nothing', async () => {
    setup();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter the graph' }), {
      target: { value: 'zzz' },
    });
    expect(await screen.findByText(/No notes match/)).toBeInTheDocument();
  });

  it('clears the filter with Escape or its button', async () => {
    setup();
    const box = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter the graph' });
    fireEvent.change(box, { target: { value: 'b' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('');
    fireEvent.change(box, { target: { value: 'b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
    expect(box.value).toBe('');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^4 notes/));
  });

  it('shows what the colours mean, and filters to one when it is chosen', () => {
    setup('Work/a.md', false, { 'Work/a.md': '', 'Home/b.md': '', 'c.md': '' });
    const work = screen.getByRole('button', { name: 'Work' });
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
    fireEvent.click(work);
    expect(screen.getByRole('searchbox')).toHaveValue('path:"Work/"');
    expect(work).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(work);
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('folds the key away and remembers that next time', () => {
    localStorage.removeItem('vault:graph-key-shut');
    setup('Work/a.md', false, { 'Work/a.md': '', 'Home/b.md': '' });
    const head = screen.getByRole('button', { name: 'Colours' });
    expect(head).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(head);
    expect(screen.queryByRole('button', { name: 'Work' })).toBeNull();
    cleanup();
    setup('Work/a.md', false, { 'Work/a.md': '', 'Home/b.md': '' });
    expect(screen.queryByRole('button', { name: 'Work' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Colours' }));
    expect(screen.getByRole('button', { name: 'Work' })).toBeInTheDocument();
    localStorage.removeItem('vault:graph-key-shut');
  });

  it('says so when there is nothing to draw, once it has finished looking', () => {
    setup(null, false, {});
    expect(screen.getByText('No notes to draw yet.')).toBeInTheDocument();
    cleanup();
    setup(null, true, {});
    expect(screen.queryByText('No notes to draw yet.')).toBeNull();
  });
});
