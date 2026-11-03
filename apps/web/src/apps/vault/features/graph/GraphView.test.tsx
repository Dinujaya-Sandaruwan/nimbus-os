import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

function setup(activeRel: string | null = 'a.md', reading = false) {
  const facts = new Map(Object.entries(TEXTS).map(([rel, text]) => [rel, extractFacts(text)]));
  const files = new Map(Object.keys(TEXTS).map((rel) => [rel, file(rel)]));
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

  it('can’t narrow without a current note', () => {
    setup(null);
    expect(screen.getByRole('button', { name: 'Around this note' })).toBeDisabled();
  });

  it('says links are still being found while notes are read', () => {
    setup('a.md', true);
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent('still reading links');
  });
});
