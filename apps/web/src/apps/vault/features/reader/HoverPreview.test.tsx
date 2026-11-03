import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeIo } from '../../shared/data/fake-io';
import { usePreviewHover, type PreviewOptions } from '../../shared/preview';
import { Resolver } from '../../shared/resolve';
import type { VaultNavigator } from '../../shared/types';

import { HoverPreviewHost } from './HoverPreview';

const NOTES: Record<string, string> = {
  'One.md':
    '---\nkind: secret\n---\n# One heading\n\nFirst body\n\n# Two heading\n\nSecond body\n\n[[Other]]\n',
  'Other.md': 'Other body\n',
  'Empty.md': '',
};

function Hovered({ rel, ...options }: { rel: string } & PreviewOptions) {
  const hover = usePreviewHover(rel, options);
  return (
    <button type="button" {...hover}>
      hover {rel}
    </button>
  );
}

const io = new FakeIo({ '/v/OnDisk.md': 'Read from disk\n' });
const open = vi.fn(() => Promise.resolve());
const follow = vi.fn(() => Promise.resolve());
const nav: VaultNavigator = { open, follow, search: vi.fn() };
const index = {
  subscribe: () => () => undefined,
  textOf: (rel: string) => NOTES[rel] ?? null,
};
const resolver = new Resolver([...Object.keys(NOTES), 'OnDisk.md']);

function show(...rels: (string | ({ rel: string } & PreviewOptions))[]) {
  render(
    <HoverPreviewHost root="/v" io={io} index={index} nav={nav} resolver={resolver} listed>
      {rels.map((item) => {
        const props = typeof item === 'string' ? { rel: item } : item;
        return <Hovered key={props.rel} {...props} />;
      })}
    </HoverPreviewHost>,
  );
}

const anchor = (rel: string) => screen.getByRole('button', { name: `hover ${rel}` });
const popover = () => screen.queryByRole('dialog');
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('HoverPreviewHost', () => {
  it('shows the note after a short rest on it, and not before', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(300);
    expect(popover()).toBeNull();
    pass(60);
    expect(popover()?.textContent).toContain('First body');
    expect(popover()?.textContent).not.toContain('secret');
  });

  it('does nothing if the pointer moves on in time', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(100);
    fireEvent.mouseLeave(anchor('One.md'));
    pass(1000);
    expect(popover()).toBeNull();
  });

  it('takes the wait it is given', () => {
    show({ rel: 'One.md', delay: 800 });
    fireEvent.mouseEnter(anchor('One.md'));
    pass(700);
    expect(popover()).toBeNull();
    pass(150);
    expect(popover()).not.toBeNull();
  });

  it('stays open while hovered, and closes once the pointer has left it', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    fireEvent.mouseLeave(anchor('One.md'));
    pass(100);
    const box = popover();
    if (box) fireEvent.mouseEnter(box);
    pass(2000);
    expect(popover()).not.toBeNull();
    if (box) fireEvent.mouseLeave(box);
    pass(300);
    expect(popover()).toBeNull();
  });

  it('moves to the next link quickly once one is up', () => {
    show('One.md', 'Other.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    fireEvent.mouseLeave(anchor('One.md'));
    fireEvent.mouseEnter(anchor('Other.md'));
    pass(130);
    expect(popover()?.textContent).toContain('Other body');
  });

  it('shows only the part a link points to', () => {
    show({ rel: 'One.md', heading: 'Two heading' });
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    expect(popover()?.textContent).toContain('Second body');
    expect(popover()?.textContent).not.toContain('First body');
  });

  it('shows the whole note if the heading has gone', () => {
    show({ rel: 'One.md', heading: 'Nowhere' });
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    expect(popover()?.textContent).toContain('First body');
  });

  it('closes on Esc, leaving the key to nobody else', () => {
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(popover()).toBeNull();
    expect(heard).not.toHaveBeenCalled();
    window.removeEventListener('keydown', heard);
  });

  it('closes on a press outside and on scrolling elsewhere, not inside', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    const box = popover();
    if (box) {
      fireEvent.scroll(box);
      fireEvent.pointerDown(box);
    }
    expect(popover()).not.toBeNull();
    fireEvent.scroll(document.body);
    expect(popover()).toBeNull();
  });

  it('never appears for something already clicked', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    fireEvent.mouseDown(anchor('One.md'));
    pass(1000);
    expect(popover()).toBeNull();
  });

  it('leaves drags alone', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'), { buttons: 1 });
    pass(1000);
    expect(popover()).toBeNull();
  });

  it('follows a link in the preview, and gets out of the way', async () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    follow.mockClear();
    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Other' }));
      await Promise.resolve();
    });
    expect(follow).toHaveBeenCalledOnce();
    expect(popover()).toBeNull();
  });

  it('offers no preview of a preview', () => {
    show('One.md');
    fireEvent.mouseEnter(anchor('One.md'));
    pass(400);
    const link = screen.getByRole('link', { name: 'Other' });
    fireEvent.mouseEnter(link);
    pass(1000);
    expect(popover()?.textContent).toContain('First body');
  });

  it('says so for an empty note', () => {
    show('Empty.md');
    fireEvent.mouseEnter(anchor('Empty.md'));
    pass(400);
    expect(popover()?.textContent).toContain('empty');
  });

  it('reads a note the index holds no text for', async () => {
    vi.useRealTimers();
    show({ rel: 'OnDisk.md', delay: 1 });
    fireEvent.mouseEnter(anchor('OnDisk.md'));
    expect(await screen.findByText('Read from disk')).toBeTruthy();
  });

  it('leaves anything but notes alone', () => {
    show('picture.png');
    fireEvent.mouseEnter(anchor('picture.png'));
    pass(1000);
    expect(popover()).toBeNull();
  });
});
