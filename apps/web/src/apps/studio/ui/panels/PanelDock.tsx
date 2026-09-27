/**
 * The panels down the right of the Studio window.
 */
import type { ToolApi } from '../../tools/types';
import { ColorPanel } from './ColorPanel';
import { HistogramPanel } from './HistogramPanel';
import { HistoryPanel } from './HistoryPanel';
import { LayersPanel } from './LayersPanel';
import { NavigatorPanel } from './NavigatorPanel';
import { PanelGroup } from './PanelGroup';
import styles from './Panels.module.css';
import { PropertiesPanel } from './PropertiesPanel';
import { SwatchesPanel } from './SwatchesPanel';

export function PanelDock({ api }: { api: ToolApi }) {
  return (
    <aside className={styles.dock} aria-label="Panels">
      <PanelGroup
        folded
        tabs={[
          { id: 'navigator', label: 'Navigator', render: () => <NavigatorPanel api={api} /> },
          { id: 'histogram', label: 'Histogram', render: () => <HistogramPanel /> },
        ]}
      />
      <PanelGroup
        tabs={[
          { id: 'color', label: 'Color', render: () => <ColorPanel api={api} /> },
          { id: 'swatches', label: 'Swatches', render: () => <SwatchesPanel api={api} /> },
        ]}
      />
      <PanelGroup
        tabs={[
          { id: 'properties', label: 'Properties', render: () => <PropertiesPanel api={api} /> },
        ]}
      />
      <PanelGroup
        grow
        tabs={[
          { id: 'layers', label: 'Layers', render: () => <LayersPanel api={api} /> },
          { id: 'history', label: 'History', render: () => <HistoryPanel /> },
        ]}
      />
    </aside>
  );
}
