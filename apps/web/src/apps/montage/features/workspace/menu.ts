/** The Window menu: workspaces, the panels in the layout, and maximizing. */
import type { MontageMenu } from '../../shared/commands/shortcuts';
import { PANEL_NAMES, type PanelId } from '../../shared/panels';
import { hasPanel, togglePanel } from './layout';
import { WORKSPACES } from './presets';
import { layoutOf, type WorkspaceState } from './store';

export interface WindowMenuContext {
  /** The panel with focus; panels opened from the menu join its frame. */
  focused: PanelId | null;
  maximized: boolean;
  toggleMaximized: () => void;
}

/** Panels in the order Premiere's Window menu lists them. */
const PANELS = (Object.keys(PANEL_NAMES) as PanelId[]).sort((a, b) =>
  PANEL_NAMES[a].localeCompare(PANEL_NAMES[b]),
);

export function windowMenu(state: WorkspaceState, context: WindowMenuContext): MontageMenu {
  const layout = layoutOf(state, state.workspace);
  return {
    label: 'Window',
    entries: [
      {
        label: 'Workspaces',
        submenu: [
          ...WORKSPACES.map(({ id, name }, index) => ({
            label: name,
            checked: state.workspace === id,
            keys: [`Alt+Shift+${String(index + 1)}`],
            onSelect: () => {
              state.setWorkspace(id);
            },
          })),
          { type: 'separator' },
          {
            label: 'Reset to Saved Layout',
            keys: ['Alt+Shift+0'],
            disabled: !(state.workspace in state.layouts),
            onSelect: state.reset,
          },
        ],
      },
      { type: 'separator' },
      {
        label: context.maximized ? 'Restore Frame Size' : 'Maximize Frame',
        keys: ['`'],
        disabled: !context.focused && !context.maximized,
        onSelect: context.toggleMaximized,
      },
      { type: 'separator' },
      ...PANELS.map((panel) => ({
        label: PANEL_NAMES[panel],
        checked: hasPanel(layout, panel),
        onSelect: () => {
          state.setLayout(togglePanel(layout, panel, context.focused ?? undefined));
        },
      })),
    ],
  };
}
