/**
 * The panels down the right of the Studio window.
 */
import type { ToolApi } from '../../tools/types';
import { LayersPanel } from './LayersPanel';
import { PanelGroup } from './PanelGroup';
import styles from './Panels.module.css';

export function PanelDock({ api }: { api: ToolApi }) {
  return (
    <aside className={styles.dock} aria-label="Panels">
      <PanelGroup
        grow
        tabs={[{ id: 'layers', label: 'Layers', render: () => <LayersPanel api={api} /> }]}
      />
    </aside>
  );
}
