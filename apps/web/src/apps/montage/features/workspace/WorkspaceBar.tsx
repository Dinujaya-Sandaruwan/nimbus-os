/** The workspace tabs in Montage's title bar, as in Premiere's header. */
import { openContextMenu } from '@/shell/menu/context-menu';

import styles from './WorkspaceBar.module.css';
import { WORKSPACES } from './presets';
import { useWorkspaceStore } from './store';

export function WorkspaceBar() {
  const workspace = useWorkspaceStore((s) => s.workspace);
  const changed = useWorkspaceStore((s) => s.workspace in s.layouts);
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);
  const reset = useWorkspaceStore((s) => s.reset);

  return (
    <div className={styles.bar} role="tablist" aria-label="Workspaces">
      {WORKSPACES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          role="tab"
          className={styles.tab}
          aria-selected={workspace === id}
          onClick={() => {
            setWorkspace(id);
          }}
          onContextMenu={(event) => {
            openContextMenu(event, [
              {
                label: 'Reset to Saved Layout',
                disabled: !(workspace === id && changed),
                onSelect: reset,
              },
            ]);
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
