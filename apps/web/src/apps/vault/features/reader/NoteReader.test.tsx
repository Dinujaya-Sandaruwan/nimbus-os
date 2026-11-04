import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FakeIo } from '../../shared/data/fake-io';
import { Resolver } from '../../shared/resolve';
import type { NoteTarget, VaultNavigator } from '../../shared/types';

import { NoteReader } from './NoteReader';

vi.mock('@/system/open', () => ({ openLinkInApp: vi.fn() }));

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(() => Promise.resolve(true)),
  render: vi.fn(() => Promise.resolve({ svg: '<svg data-testid="diagram"></svg>' })),
}));
vi.mock('mermaid', () => ({ default: mermaid }));

const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

class NearAtOnce {
  constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
  observe() {
    this.callback([{ isIntersecting: true }]);
  }
  disconnect() {
    return undefined;
  }
}
vi.stubGlobal('IntersectionObserver', NearAtOnce);
const follow = vi.fn();
const search = vi.fn();
const nav: VaultNavigator = { open: vi.fn(), follow, search };

afterEach(cleanup);

function show(
  text: string,
  {
    notes = {},
    onToggleTask = vi.fn(),
    target = null,
    listed = true,
    io = new FakeIo(),
    onStartWriting,
  }: {
    io?: FakeIo;
    notes?: Record<string, string>;
    onToggleTask?: (line: number) => void;
    target?: NoteTarget | null;
    listed?: boolean;
    onStartWriting?: () => void;
  } = {},
) {
  const rels = ['Home.md', 'pic.png', ...Object.keys(notes)];
  const index = {
    subscribe: () => () => undefined,
    textOf: (rel: string) => notes[rel] ?? null,
  };
  return render(
    <NoteReader
      rel="Home.md"
      text={text}
      root="/v"
      io={io}
      index={index}
      nav={nav}
      resolver={new Resolver(rels)}
      listed={listed}
      onToggleTask={onToggleTask}
      target={target}
      onStartWriting={onStartWriting}
    />,
  );
}

describe('NoteReader', () => {
  it('doesn’t show a first heading that only repeats the note’s name', () => {
    const { container } = show('# home\n\nSome words\n\n# Home');
    const headings = container.querySelectorAll('h1');
    expect(headings).toHaveLength(2);
    expect(headings[0]?.className).toContain('titleEcho');
    expect(headings[0]).toHaveAttribute('data-heading', 'home');
    expect(headings[1]?.className).not.toContain('titleEcho');
  });

  it('shows a first heading that says something else', () => {
    const { container } = show('# Something else\n\nWords');
    expect(container.querySelector('h1')?.className).not.toContain('titleEcho');
  });

  it('renders the structure of a note', () => {
    show('# Title\n\nSome **bold** text\n\n- one\n- two\n\n> quoted\n\n---\n\n`code`');
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument();
    expect(screen.getByText('bold').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('quoted').closest('blockquote')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();
    expect(screen.getByText('code').tagName).toBe('CODE');
  });

  it('turns a box into a toggle for its own source line', () => {
    const onToggleTask = vi.fn();
    show('intro\n\n- [ ] first\n- [x] second\n  - [ ] nested', { onToggleTask });
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((box) => (box as HTMLInputElement).checked)).toEqual([false, true, false]);
    fireEvent.click(boxes[0]!);
    expect(onToggleTask).toHaveBeenLastCalledWith(2);
    fireEvent.click(boxes[2]!);
    expect(onToggleTask).toHaveBeenLastCalledWith(4);
  });

  it('follows wikilinks with their heading, and marks ones that lead nowhere', async () => {
    show('[[Home#Part|there]] and [[Ghost]]');
    const there = screen.getByRole('link', { name: 'there' });
    expect(there.className).not.toMatch(/unresolved/);
    fireEvent.click(there);
    await waitFor(() =>
      expect(follow).toHaveBeenLastCalledWith('Home', 'Home.md', {
        newTab: false,
        heading: 'Part',
        block: undefined,
      }),
    );
    expect(screen.getByRole('link', { name: 'Ghost' }).className).toMatch(/unresolved/);
  });

  it('does not call a link missing before the folders have all been listed', () => {
    show('[[Ghost]]', { listed: false });
    expect(screen.getByRole('link', { name: 'Ghost' }).className).not.toMatch(/unresolved/);
  });

  it('searches when a tag is clicked', () => {
    show('See #work/deep today');
    fireEvent.click(screen.getByRole('button', { name: '#work/deep' }));
    expect(search).toHaveBeenLastCalledWith('tag:work/deep');
  });

  it('draws callouts, with their kind and fold', () => {
    show('> [!warning] Careful\n> body text\n\n> [!tip]-\n> hidden');
    expect(screen.getByText('Careful')).toBeInTheDocument();
    expect(screen.getByText('body text')).toBeInTheDocument();
    const tip = screen.getByText('Tip').closest('details');
    expect(tip).not.toBeNull();
    expect(tip).not.toHaveAttribute('open');
  });

  it('shows frontmatter as properties, not as text', () => {
    show('---\nauthor: Someone\ntags: [a, b]\n---\nbody');
    const panel = screen.getByLabelText('Properties');
    expect(within(panel).getByText('author')).toBeInTheDocument();
    expect(within(panel).getByText('Someone')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: '#a' })).toBeInTheDocument();
  });

  it('makes properties read as what they are', () => {
    show(
      '---\ndone: true\nsite: https://example.com/page\nparent: "[[Other]]"\nsteps: [one, two]\n---\nbody',
      { notes: { 'Other.md': 'x' } },
    );
    const panel = screen.getByLabelText('Properties');
    expect(within(panel).getByRole('checkbox', { name: 'done' })).toBeChecked();
    expect(within(panel).getByRole('checkbox', { name: 'done' })).toBeDisabled();
    expect(within(panel).getByRole('link', { name: 'https://example.com/page' })).toHaveAttribute(
      'href',
      'https://example.com/page',
    );
    expect(within(panel).getByRole('link', { name: 'Other' })).toBeInTheDocument();
    expect(within(panel).getByText('one')).toBeInTheDocument();
  });

  it('remembers that properties were folded', () => {
    localStorage.clear();
    const text = '---\nauthor: Someone\n---\nbody';
    const { unmount } = show(text);
    const panel = screen.getByText('Properties').closest('details');
    expect(panel).toHaveAttribute('open');
    if (panel) {
      panel.open = false;
      fireEvent(panel, new Event('toggle'));
    }
    unmount();
    show(text);
    expect(screen.getByText('Properties').closest('details')).not.toHaveAttribute('open');
    localStorage.clear();
  });

  it('draws raw HTML through the allowlist rather than as text', () => {
    const { container } = show(
      '<div align="center" onclick="alert(1)">\n<b>Hello</b> <script>alert(2)</script>\n<iframe src="https://example.com/x"></iframe>\n</div>',
    );
    expect(container.textContent).not.toContain('<div');
    expect(container.textContent).not.toContain('alert');
    const bold = screen.getByText('Hello');
    expect(bold.tagName).toBe('B');
    const box = bold.closest('div');
    expect(box?.style.textAlign).toBe('center');
    expect(box).not.toHaveAttribute('onclick');
    expect(container.querySelector('iframe, script')).toBeNull();
    expect(screen.getByRole('link', { name: /example\.com/ })).toHaveAttribute(
      'href',
      'https://example.com/x',
    );
  });

  it('shows a vault image from raw HTML, inside a block or a line of text', async () => {
    const io = new FakeIo({ '/v/pic.png': 'x' });
    URL.createObjectURL = vi.fn(() => 'blob:pic');
    URL.revokeObjectURL = vi.fn();
    show('<img src="pic.png" alt="Pic">', { io });
    expect(await screen.findByRole('img', { name: 'Pic' })).toHaveAttribute('src', 'blob:pic');
  });

  it('says where a web link goes, and how to reach a page that won’t show in the app', () => {
    show('[Site](https://example.com/x)');
    const title = screen.getByRole('link', { name: 'Site' }).getAttribute('title');
    expect(title).toContain('https://example.com/x');
    expect(title).toContain('browser tab');
  });

  it('draws math in a line and as a block', async () => {
    const { container } = show('See $x^2$ here\n\n$$\ny^2\n$$');
    await waitFor(() => expect(container.querySelectorAll('.katex').length).toBe(2));
    expect(container.querySelector('[data-line="2"] .katex-display')).not.toBeNull();
  });

  it('says what’s wrong with a formula and keeps what was written', async () => {
    const { container } = show('See $x^{$ here\n\n$$\ny^{\n$$');
    expect(await screen.findByText(/Couldn’t draw this formula\. Expected/)).toBeInTheDocument();
    expect(screen.getByText('y^{')).toBeInTheDocument();
    expect(screen.getByText('$x^{$')).toHaveAttribute('title', expect.stringMatching(/^Expected/));
    expect(container.querySelector('.katex')).toBeNull();
  });

  it('draws a Mermaid block as a picture, saying so while it does', async () => {
    show('```mermaid\ngraph TD; A-->B\n```');
    expect(screen.getByRole('status', { name: 'Drawing the diagram' })).toBeInTheDocument();
    expect(await screen.findByTestId('diagram')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says what’s wrong with a diagram and keeps what was written', async () => {
    mermaid.parse.mockRejectedValueOnce(new Error('Parse error on line 1:\nExpecting SQE, got PS'));
    show('```mermaid\nnot a diagram\n```');
    expect(
      await screen.findByText('Couldn’t draw this diagram. There’s a mistake on line 1.'),
    ).toBeInTheDocument();
    expect(screen.getByText('not a diagram')).toBeInTheDocument();
    expect(screen.getByText('What the parser said').closest('details')).not.toHaveAttribute('open');
    expect(screen.getByText(/Expecting SQE/).closest('details')).toBeInTheDocument();
  });

  it('plays sound and video in the browser’s own player, once they’re read', async () => {
    const io = new FakeIo({ '/v/talk.mp3': 'x', '/v/clip.webm': 'x' });
    URL.createObjectURL = vi.fn(() => 'blob:media');
    URL.revokeObjectURL = vi.fn();
    const { container } = show('![[talk.mp3]]\n\n![[clip.webm|320]]', {
      io,
      notes: { 'talk.mp3': '', 'clip.webm': '' },
    });
    expect(screen.getByRole('img', { name: 'Loading talk.mp3' })).toBeInTheDocument();
    await waitFor(() => expect(container.querySelector('audio')).not.toBeNull());
    expect(container.querySelector('audio')).toHaveAttribute('src', 'blob:media');
    expect(container.querySelector('audio')).toHaveAttribute('controls');
    await waitFor(() => expect(container.querySelector('video')).not.toBeNull());
    expect(container.querySelector('video')).toHaveAttribute('width', '320');
    expect(screen.getByText('talk.mp3')).toBeInTheDocument();
  });

  it('offers to open a sound it can’t play, rather than a dead player', async () => {
    const io = new FakeIo({ '/v/talk.mp3': 'x' });
    URL.createObjectURL = vi.fn(() => 'blob:media');
    URL.revokeObjectURL = vi.fn();
    const { container } = show('![[talk.mp3]]', { io, notes: { 'talk.mp3': '' } });
    await waitFor(() => expect(container.querySelector('audio')).not.toBeNull());
    const audio = container.querySelector('audio');
    if (audio) fireEvent.error(audio);
    expect(container.querySelector('audio')).toBeNull();
    expect(screen.getByRole('button', { name: /talk\.mp3/ })).toBeInTheDocument();
  });

  it('shows closing tags alone as nothing at all', () => {
    const { container } = show('</div>');
    expect(container.textContent).not.toContain('div');
  });

  it('embeds other notes and a heading of them', () => {
    show('![[Other]]\n\n![[Other#Second]]', {
      notes: { 'Other.md': '# First\nfirst text\n# Second\nsecond text' },
    });
    expect(screen.getAllByText('first text')).toHaveLength(1);
    expect(screen.getAllByText('second text')).toHaveLength(2);
  });

  it('stops a note that embeds itself, directly or through another', () => {
    show('![[Home]]\n\n![[Loop]]', {
      notes: { 'Home.md': 'start ![[Loop]]', 'Loop.md': 'looped ![[Home]]' },
    });
    expect(screen.getAllByText(/looped/)).toHaveLength(1);
  });

  it('says when an embedded heading is not there', () => {
    show('![[Other#Nope]]', { notes: { 'Other.md': '# First' } });
    expect(screen.getByText(/no “Nope”/)).toBeInTheDocument();
  });

  it('tells a task under way from a finished one', () => {
    show('- [/] going\n- [x] done');
    const [going, done] = screen.getAllByRole<HTMLInputElement>('checkbox');
    expect(going?.checked).toBe(false);
    expect(going?.indeterminate).toBe(true);
    expect(going).toHaveAttribute('data-mark', '/');
    expect(done?.checked).toBe(true);
    expect(done).not.toHaveAttribute('data-mark');
  });

  it('shows footnotes after the text', () => {
    show('Claim[^a].\n\n[^a]: The source');
    const section = screen.getByLabelText('Footnotes');
    expect(within(section).getByText('The source')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1' })).toBeInTheDocument();
  });

  it('goes straight to a footnote from its number, and marks it', () => {
    scrollIntoView.mockClear();
    show('Claim[^a].\n\n[^a]: The source');
    fireEvent.click(screen.getByRole('link', { name: '1' }));
    const note = screen.getByText('The source').closest('[data-footnote]');
    expect(scrollIntoView.mock.contexts[0]).toBe(note);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    expect(note?.className).toMatch(/flash/);
  });

  it('scrolls to the line it was asked for', async () => {
    scrollIntoView.mockClear();
    show('# One\n\ntwo\n\n# Three', { target: { line: 4 } });
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByRole('heading', { name: 'Three' }));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('reads an image from the vault once it nears the screen', async () => {
    const createObjectURL = vi.fn(() => 'blob:picture');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const io = new FakeIo({ '/v/pic.png': new Uint8Array([1, 2]) });
    show('![[pic.png|120x80]]', { io });
    const image = await screen.findByRole('img', { name: 'pic.png' });
    expect(image).toHaveAttribute('src', 'blob:picture');
    expect(image).toHaveAttribute('width', '120');
  });

  it('says when an image cannot be read', async () => {
    show('![[pic.png]]');
    expect(await screen.findByText(/Couldn’t load/)).toBeInTheDocument();
  });

  it('says a blank note is empty', () => {
    show('');
    expect(screen.getByText('This note is empty.')).toBeInTheDocument();
  });

  it('offers to start writing in a blank note, when it can', () => {
    const onStartWriting = vi.fn();
    show('', { onStartWriting });
    fireEvent.click(screen.getByRole('button', { name: 'Start writing' }));
    expect(onStartWriting).toHaveBeenCalledOnce();
  });

  it('doesn’t offer it on a note with something in it', () => {
    show('text', { onStartWriting: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Start writing' })).toBeNull();
  });

  it('never lets raw HTML through as HTML', () => {
    const { container } = show('<img src=x onerror=alert(1)>\n\n<script>bad()</script>');
    expect(container.querySelector('img, script')).toBeNull();
    expect(container.innerHTML).not.toMatch(/onerror|bad\(\)/);
    expect(screen.getByText('x not found')).toBeInTheDocument();
  });
});
