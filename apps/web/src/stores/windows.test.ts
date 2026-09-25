import { beforeEach, describe, expect, it } from 'vitest';

import { useWindowsStore } from './windows';

const store = () => useWindowsStore.getState();

function openTerminal(): string {
  const id = store().open('terminal');
  if (!id) throw new Error('terminal did not open');
  return id;
}

beforeEach(() => {
  useWindowsStore.setState({
    windows: {},
    order: [],
    focusedId: null,
    activeSpace: 0,
    spaceCount: 1,
  });
});

describe('windows store', () => {
  it('opens windows focused and on top', () => {
    const a = store().open('terminal');
    const b = store().open('terminal');
    expect(a).not.toBe(b);
    expect(store().focusedId).toBe(b);
    expect(store().order).toEqual([a, b]);
  });

  it('ignores unknown apps', () => {
    expect(store().open('nope')).toBeNull();
  });

  it('raises a window when it is focused', () => {
    const a = openTerminal();
    const b = openTerminal();
    store().focus(a);
    expect(store().order).toEqual([b, a]);
    expect(store().focusedId).toBe(a);
  });

  it('moves focus to the next window when one closes or minimises', () => {
    const a = openTerminal();
    const b = openTerminal();
    store().minimize(b);
    expect(store().focusedId).toBe(a);
    store().close(a);
    expect(store().focusedId).toBeNull();
    store().restore(b);
    expect(store().windows[b]?.minimized).toBe(false);
    expect(store().focusedId).toBe(b);
  });

  it('maximises and restores the previous bounds', () => {
    const id = openTerminal();
    const before = store().windows[id]?.bounds;
    store().toggleMaximize(id);
    expect(store().windows[id]?.mode).toBe('maximized');
    expect(store().windows[id]?.bounds.y).toBe(28);
    store().toggleMaximize(id);
    expect(store().windows[id]?.bounds).toEqual(before);
  });

  it('keeps windows per desktop', () => {
    const a = openTerminal();
    store().addSpace();
    store().setActiveSpace(1);
    expect(store().focusedId).toBeNull();
    const b = openTerminal();
    expect(store().windows[b]?.space).toBe(1);
    store().focus(a);
    expect(store().activeSpace).toBe(0);
    store().removeSpace(1);
    expect(store().windows[b]?.space).toBe(0);
    expect(store().spaceCount).toBe(1);
  });
});
