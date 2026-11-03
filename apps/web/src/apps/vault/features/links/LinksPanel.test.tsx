import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildLinkGraph } from '../../shared/links';
import { extractFacts } from '../../shared/markdown/facts';
import { PreviewContext } from '../../shared/preview';
import { NOTE_END, TopLine } from '../../shared/topLine';

import { LinksPanel, type LinksTab } from './LinksPanel';

afterEach(cleanup);
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const TEXTS: Record<string, string> = {
  'Home.md': '# One\n## Two\n[[Plan]] and [[Ghost]] and [[pic.png]]',
  'Plan.md': 'back to [[Home]]\nagain [[Home#One]]',
  'Lone.md': 'alone',
  'Teller.md': 'first\nthe home of it, and home again\n[[Home]] is not a mention here',
};
const FACTS = new Map(Object.entries(TEXTS).map(([rel, text]) => [rel, extractFacts(text)]));
const GRAPH = buildLinkGraph([...Object.keys(TEXTS), 'pic.png'], FACTS);

function setup(
  tab: LinksTab,
  rel: string | null = 'Home.md',
  reading = false,
  topLine = new TopLine(),
) {
  const open = vi.fn(() => Promise.resolve());
  const follow = vi.fn(() => Promise.resolve());
  const onTabChange = vi.fn();
  const onLinkMention = vi.fn(() => Promise.resolve());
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
      notes={Object.keys(TEXTS)}
      topLine={topLine}
      onLinkMention={onLinkMention}
    />,
  );
  return { open, follow, onTabChange, onLinkMention };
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
          notes={[]}
          topLine={new TopLine()}
          onLinkMention={vi.fn()}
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

  it('lights up the link in each snippet', () => {
    setup('backlinks');
    const lit = [...document.querySelectorAll('mark')].map((mark) => mark.textContent);
    expect(lit).toEqual(['[[Home]]', '[[Home#One]]', '[[Home]]']);
  });

  it('shows two links on one line as one snippet, counted twice', () => {
    TEXTS['Twice.md'] = '[[Home]] and [[home]]';
    const facts = new Map(FACTS).set('Twice.md', extractFacts(TEXTS['Twice.md']));
    const graph = buildLinkGraph(Object.keys(TEXTS), facts);
    render(
      <LinksPanel
        tab="backlinks"
        onTabChange={vi.fn()}
        rel="Home.md"
        graph={graph}
        facts={facts.get('Home.md')}
        index={{ textOf: (at) => TEXTS[at] ?? null }}
        nav={{ open: vi.fn(), follow: vi.fn(), search: vi.fn() }}
        reading={false}
        notes={Object.keys(TEXTS)}
        topLine={new TopLine()}
        onLinkMention={vi.fn()}
      />,
    );
    delete TEXTS['Twice.md'];
    const row = screen.getByRole('button', { name: /^Twice/ });
    expect(row).toHaveTextContent('2');
    expect(screen.getAllByRole('button', { name: '[[Home]] and [[home]]' })).toHaveLength(1);
  });

  it('keeps unlinked mentions folded until asked, then offers to link each', async () => {
    const { onLinkMention, open } = setup('backlinks');
    expect(screen.queryByText(/the home of it/)).not.toBeInTheDocument();
    const fold = screen.getByRole('button', { name: 'Unlinked mentions' });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(fold);

    // One row for each time it's said, as each can be linked on its own.
    const said = screen.getAllByRole('button', { name: 'the home of it, and home again' });
    expect(said).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Link' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Teller2' })).toBeInTheDocument();
    fireEvent.click(said[0]!);
    expect(open).toHaveBeenCalledWith('Teller.md', { newTab: false, line: 1 });

    fireEvent.click(screen.getAllByRole('button', { name: 'Link' })[1]!);
    await waitFor(() => {
      expect(onLinkMention).toHaveBeenCalledWith({
        from: 'Teller.md',
        line: 1,
        start: 20,
        end: 24,
        written: 'home',
      });
    });
  });

  it('says so when nothing mentions the note', () => {
    setup('backlinks', 'Lone.md');
    fireEvent.click(screen.getByRole('button', { name: 'Unlinked mentions' }));
    expect(screen.getByText('No other notes mention this one by name.')).toBeInTheDocument();
  });

  it('marks the heading being read in the outline, and keeps it in view', () => {
    const topLine = new TopLine();
    setup('outline', 'Home.md', false, topLine);
    const heading = (name: string) => screen.getByRole('button', { name });
    expect(heading('One')).toHaveAttribute('aria-current', 'location');
    expect(heading('Two')).not.toHaveAttribute('aria-current');

    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    act(() => topLine.set(1));
    expect(heading('Two')).toHaveAttribute('aria-current', 'location');
    expect(heading('One')).not.toHaveAttribute('aria-current');
    expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });

    act(() => topLine.set(-1));
    expect(heading('One')).not.toHaveAttribute('aria-current');
    act(() => topLine.set(NOTE_END));
    expect(heading('Two')).toHaveAttribute('aria-current', 'location');
  });
});
