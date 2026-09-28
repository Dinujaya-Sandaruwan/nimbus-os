import { describe, expect, it, vi } from 'vitest';

import type { MontageAction } from '../../shared/commands/shortcuts';
import { hasPanel } from './layout';
import { windowMenu } from './menu';
import type { WorkspaceState } from './store';

function state(patch: Partial<WorkspaceState> = {}): WorkspaceState {
  return {
    workspace: 'editing',
    layouts: {},
    setWorkspace: vi.fn(),
    setLayout: vi.fn(),
    reset: vi.fn(),
    ...patch,
  };
}

const context = { focused: null, maximized: false, toggleMaximized: vi.fn() };

const entry = (menu: ReturnType<typeof windowMenu>, label: string) =>
  menu.entries.find((e): e is MontageAction => 'label' in e && e.label === label);

describe('Window menu', () => {
  it('ticks the panels in the layout and toggles them', () => {
    const s = state();
    const menu = windowMenu(s, context);
    const timeline = entry(menu, 'Timeline');
    expect(timeline?.checked).toBe(true);
    expect(entry(menu, 'Lumetri Color')?.checked).toBe(false);
    timeline?.onSelect?.();
    const [layout] = vi.mocked(s.setLayout).mock.calls[0] ?? [];
    if (!layout) throw new Error('setLayout wasn’t called');
    expect(hasPanel(layout, 'timeline')).toBe(false);
  });

  it('switches workspaces and resets only a changed one', () => {
    const s = state();
    const workspaces = entry(windowMenu(s, context), 'Workspaces')?.submenu ?? [];
    const color = workspaces.find((e): e is MontageAction => 'label' in e && e.label === 'Color');
    color?.onSelect?.();
    expect(s.setWorkspace).toHaveBeenCalledWith('color');
    const reset = workspaces.at(-1) as MontageAction;
    expect(reset.disabled).toBe(true);
  });
});
