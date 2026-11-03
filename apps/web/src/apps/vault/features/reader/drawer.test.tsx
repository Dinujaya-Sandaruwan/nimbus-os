import { act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Drawn, DrawnContext } from '../../shared/blockDrawer';

import { makeDrawer } from './drawer';
import type { DrawerVault } from './DrawnPart';

const vault = {
  rel: 'Note.md',
  root: '/vault',
  io: {},
  index: { subscribe: () => () => undefined, textOf: () => null },
  nav: {},
  resolveFrom: () => () => null,
} as unknown as DrawerVault;

const context: DrawnContext = {
  listed: true,
  previews: null,
  scroller: null,
  footnotes: new Map(),
};

const hosts: HTMLElement[] = [];

function draw(source: string) {
  const host = document.createElement('div');
  document.body.append(host);
  hosts.push(host);
  const onToggleTask = vi.fn();
  let drawn: Drawn | undefined;
  act(() => {
    drawn = makeDrawer(vault)(host, { kind: 'blocks', source, onToggleTask }, context);
  });
  return { host, drawn, onToggleTask };
}

afterEach(() => {
  while (hosts.length) hosts.pop()?.remove();
});

describe('drawing part of a note as the reader does', () => {
  it('draws a folded callout folded', () => {
    const { host } = draw('> [!warning]- Careful\n> Inside');
    expect(host.querySelector('details')?.open).toBe(false);
    expect(host.querySelector('summary')?.textContent).toContain('Careful');
    expect(host.textContent).not.toContain('[!warning]');
  });

  it('draws a foldable callout that starts open, open', () => {
    expect(draw('> [!note]+ Heads up\n> Inside').host.querySelector('details')?.open).toBe(true);
  });

  it('draws a callout that can not fold, with its text', () => {
    const { host } = draw('> [!note] Heads up\n> Inside');
    expect(host.querySelector('details')).toBeNull();
    expect(host.textContent).toContain('Inside');
  });

  it('draws raw HTML', () => {
    const { host } = draw('<div>\n<kbd>Esc</kbd>\n</div>');
    expect(host.querySelector('kbd')?.textContent).toBe('Esc');
  });

  it('draws over what it drew', () => {
    const { host, drawn, onToggleTask } = draw('> [!note] One\n> Text');
    const first = host.firstElementChild;
    act(() => {
      drawn?.update({ kind: 'blocks', source: '> [!note] Two\n> Text', onToggleTask }, context);
    });
    expect(host.firstElementChild).toBe(first);
    expect(host.textContent).toContain('Two');
  });

  it('draws the properties, with a box for a yes or no', () => {
    const host = document.createElement('div');
    hosts.push(host);
    const onChange = vi.fn();
    act(() => {
      makeDrawer(vault)(
        host,
        {
          kind: 'properties',
          frontmatter: { properties: [{ key: 'done', value: 'true' }], endLine: 2 },
          onChange,
        },
        context,
      );
    });
    expect(host.textContent).toContain('Properties');
    const box = host.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(box?.checked).toBe(true);
    act(() => box?.click());
    expect(onChange).toHaveBeenCalledWith(0, 'false');
  });
});
