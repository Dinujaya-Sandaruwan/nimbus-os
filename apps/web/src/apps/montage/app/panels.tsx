/** What each panel of the dock shows. */
import { HistoryPanel } from '../features/history/HistoryPanel';
import { PANEL_NAMES, type PanelId } from '../shared/panels';
import styles from './Workspace.module.css';

function Placeholder({ panel }: { panel: PanelId }) {
  return <div className={styles.placeholder}>{PANEL_NAMES[panel]}</div>;
}

export function PanelContent({ panel }: { panel: PanelId }) {
  switch (panel) {
    case 'history':
      return <HistoryPanel />;
    default:
      return <Placeholder panel={panel} />;
  }
}
