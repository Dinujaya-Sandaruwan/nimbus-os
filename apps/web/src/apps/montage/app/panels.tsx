/** What each panel of the dock shows. */
import { EffectsPanel } from '../features/effects/EffectsPanel';
import { HistoryPanel } from '../features/history/HistoryPanel';
import { ProgramMonitor } from '../features/monitors/ProgramMonitor';
import { SourceMonitor } from '../features/monitors/SourceMonitor';
import { ProjectPanel } from '../features/project/ProjectPanel';
import { TimelinePanel } from '../features/timeline/TimelinePanel';
import { ToolsPanel } from '../features/tools/ToolsPanel';
import { PANEL_NAMES, type PanelId } from '../shared/panels';
import styles from './Workspace.module.css';

function Placeholder({ panel }: { panel: PanelId }) {
  return <div className={styles.placeholder}>{PANEL_NAMES[panel]}</div>;
}

export function PanelContent({ panel }: { panel: PanelId }) {
  switch (panel) {
    case 'project':
      return <ProjectPanel />;
    case 'history':
      return <HistoryPanel />;
    case 'timeline':
      return <TimelinePanel />;
    case 'source':
      return <SourceMonitor />;
    case 'program':
      return <ProgramMonitor />;
    case 'tools':
      return <ToolsPanel />;
    case 'effects':
      return <EffectsPanel />;
    default:
      return <Placeholder panel={panel} />;
  }
}
