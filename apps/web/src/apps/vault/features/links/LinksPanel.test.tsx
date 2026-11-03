import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildLinkGraph } from '../../shared/links';
import { extractFacts } from '../../shared/markdown/facts';
import { PreviewContext } from '../../shared/preview';

import { LinksPanel, type LinksTab } from './LinksPanel';

afterEach(cleanup);

const TEXTS: Record<string, string> = {
  'Home.md': '# One\n## Two\n[[Plan]] and [[Ghost]] and [[pic.png]]',
  'Plan.md': 'back to [[Home]]\nagain [[Home#One]]',
  'Lone.md': 'alone',
};
const FACTS = new Map(Object.entries(TEXTS).map(([rel, text]) => [rel, extractFacts(text)]));
const GRAPH = buildLinkGraph([...Object.keys(TEXTS), 'pic.png'], FACTS);

function setup(tab: LinksTab, rel: string | null = 'Home.md', reading = false) {
  const open = vi.fn(() => Promise.resolve());
  const follow = vi.fn(() => Promise.resolve());
  const onTabChange = vi.fn();
  render(
    <LinksPanel
      tab={tab}
      onTabChange={onTabChange}
      rel={rel}
      graph={GRAPH}
      facts={rel ? FACTS.get(rel) : undefined}
      index={{ textOf: (at) => TEXTS[at] ?? null }}
      nav={{ open, follow, search: vi.fn() }}
      reading={reading}
    />,
  );
  return { open, follow, onTabChange };
}

describe('LinksPanel', () => {
  it('shows each note linking here, the words around the link, and goes to them', () => {
    const { open } = setup('backlinks');
    fireEvent.click(screen.getByRole('button', { name: 'again [[Home#One]]' }));
    expect(open).toHaveBeenCalledWith('Plan.md', { newTab: false, line: 1 });
    expect(screen.getByRole('button', { name: /^Plan/ })).toHaveTextContent('2');
  });

  it('previews a backlinking note beside the panel', () => {
    const show = vi.fn();
    render(
      <PreviewContext.Provider value={{ show, leave: vi.fn(), cancel: vi.fn() }}>
        <LinksPanel
          tab="backlinks"
          onTabChange={vi.fn()}
          rel="Home.md"
          graph={GRAPH}
          facts={FACTS.get('Home.md')}
          index={{ textOf: (at) => TEXTS[at] ?? null }}
          nav={{ open: vi.fn(), follow: vi.fn(), search: vi.fn() }}
          reading={false}
        />
      </PreviewContext.Provider>,
    );
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^Plan/ }));
    expect(show).toHaveBeenCalledWith(expect.anything(), 'Plan.md', { side: 'beside' });
  });

  it('separates links that lead somewhere from ones that do not yet', async () => {
    const { open, follow } = setup('outgoing');
    fireEvent.click(screen.getByRole('button', { name: /Plan/ }));
    expect(open).toHaveBeenCalledWith('Plan.md', { newTab: false });
    expect(screen.getByRole('button', { name: /pic\.png/ })).toBeInTheDocument();
    expect(screen.getByText('Not created yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ghost/ }));
    await waitFor(() => expect(follow).toHaveBeenCalledWith('Ghost', 'Home.md'));
  });

  it('lists headings as an outline that scrolls to them', () => {
    const { open } = setup('outline');
    fireEvent.click(screen.getByRole('button', { name: 'Two' }));
    expect(open).toHaveBeenCalledWith('Home.md', { line: 1 });
  });

  it('never claims nothing links here while notes are still being read', () => {
    setup('backlinks', 'Lone.md', true);
    expect(screen.queryByText(/No notes link here/)).toBeNull();
    expect(screen.getByText(/more may appear/)).toBeInTheDocument();
  });

  it('says so when there really is nothing', () => {
    setup('backlinks', 'Lone.md');
    expect(screen.getByText(/No notes link here/)).toBeInTheDocument();
  });

  it('asks for a note when none is open', () => {
    setup('backlinks', null);
    expect(screen.getByText(/Open a note/)).toBeInTheDocument();
  });
});
