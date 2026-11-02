import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useWindowsStore, type WindowEntry } from '@/stores/windows';

import { WindowManager } from './WindowManager';

vi.mock('./Window', () => ({
  Window: ({ entry }: { entry: WindowEntry }) => <div data-testid={entry.id} />,
}));

const bounds = { x: 0, y: 0, width: 400, height: 300 };
const entry = (id: string) => ({ id, space: 0, bounds }) as WindowEntry;
const initial = useWindowsStore.getState();

afterEach(() => useWindowsStore.setState(initial, true));

describe('WindowManager', () => {
  it('stacks the layers themselves, since each is transformed and a z-index inside one stays inside', () => {
    useWindowsStore.setState({
      windows: { w1: entry('w1'), w2: entry('w2') },
      order: ['w2', 'w1'],
      focusedId: 'w1',
      activeSpace: 0,
    });
    const { getByTestId } = render(<WindowManager />);
    const zOf = (id: string) => getByTestId(id).parentElement?.style.zIndex;
    expect(zOf('w1')).toBe('2');
    expect(zOf('w2')).toBe('1');
  });
});
