/** What each panel of the dock shows. */
import { AudioMetersPanel } from '../features/audio-meters/AudioMetersPanel';
import { AudioClipMixerPanel } from '../features/audio-mixer/AudioClipMixerPanel';
import { AudioTrackMixerPanel } from '../features/audio-mixer/AudioTrackMixerPanel';
import { TextPanel } from '../features/captions/TextPanel';
import { EffectControlsPanel } from '../features/effect-controls/EffectControlsPanel';
import { EffectsPanel } from '../features/effects/EffectsPanel';
import { EssentialGraphicsPanel } from '../features/essential-graphics/EssentialGraphicsPanel';
import { EssentialSoundPanel } from '../features/essential-sound/EssentialSoundPanel';
import { HistoryPanel } from '../features/history/HistoryPanel';
import { LumetriColorPanel } from '../features/lumetri/LumetriColorPanel';
import { LumetriScopesPanel } from '../features/lumetri-scopes/LumetriScopesPanel';
import { MarkersPanel } from '../features/markers/MarkersPanel';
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
    case 'effect-controls':
      return <EffectControlsPanel />;
    case 'effects':
      return <EffectsPanel />;
    case 'audio-meters':
      return <AudioMetersPanel />;
    case 'audio-track-mixer':
      return <AudioTrackMixerPanel />;
    case 'audio-clip-mixer':
      return <AudioClipMixerPanel />;
    case 'essential-graphics':
      return <EssentialGraphicsPanel />;
    case 'essential-sound':
      return <EssentialSoundPanel />;
    case 'lumetri-color':
      return <LumetriColorPanel />;
    case 'lumetri-scopes':
      return <LumetriScopesPanel />;
    case 'text':
      return <TextPanel />;
    case 'markers':
      return <MarkersPanel />;
    default:
      return <Placeholder panel={panel} />;
  }
}
