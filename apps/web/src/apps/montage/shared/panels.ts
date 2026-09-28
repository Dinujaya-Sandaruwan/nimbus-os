/** Montage's panels, named as Premiere names them. */
export type PanelId =
  | 'project'
  | 'media-browser'
  | 'source'
  | 'program'
  | 'timeline'
  | 'tools'
  | 'audio-meters'
  | 'effect-controls'
  | 'effects'
  | 'audio-track-mixer'
  | 'audio-clip-mixer'
  | 'essential-graphics'
  | 'essential-sound'
  | 'lumetri-color'
  | 'lumetri-scopes'
  | 'text'
  | 'markers'
  | 'history'
  | 'info';

export const PANEL_NAMES: Record<PanelId, string> = {
  project: 'Project',
  'media-browser': 'Media Browser',
  source: 'Source',
  program: 'Program',
  timeline: 'Timeline',
  tools: 'Tools',
  'audio-meters': 'Audio Meters',
  'effect-controls': 'Effect Controls',
  effects: 'Effects',
  'audio-track-mixer': 'Audio Track Mixer',
  'audio-clip-mixer': 'Audio Clip Mixer',
  'essential-graphics': 'Essential Graphics',
  'essential-sound': 'Essential Sound',
  'lumetri-color': 'Lumetri Color',
  'lumetri-scopes': 'Lumetri Scopes',
  text: 'Text',
  markers: 'Markers',
  history: 'History',
  info: 'Info',
};

/** Panels that are narrow strips and read better without a tab title. */
export const STRIP_PANELS: ReadonlySet<PanelId> = new Set(['tools', 'audio-meters']);
