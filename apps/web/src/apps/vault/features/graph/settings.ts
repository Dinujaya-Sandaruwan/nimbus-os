/** How someone likes their graph drawn, kept on this computer for every Vault window. */

const KEY = 'vault:graph-settings';

export interface GraphSettings {
  /** Times the usual size of a note. */
  nodeSize: number;
  /** How long a link wants to be, in the graph's own units. */
  linkLength: number;
  /** Times the usual push between notes. */
  repel: number;
  /** The zoom at which names start to come in. */
  labelsFrom: number;
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  nodeSize: 1,
  linkLength: 56,
  repel: 1,
  labelsFrom: 0.6,
};

export interface SettingControl {
  key: keyof GraphSettings;
  label: string;
  /** What moving it does, in a few words. */
  hint: string;
  min: number;
  max: number;
  step: number;
  shown: (value: number) => string;
}

const times = (value: number) => `${value.toFixed(1)}×`;

export const GRAPH_SETTING_CONTROLS: readonly SettingControl[] = [
  {
    key: 'nodeSize',
    label: 'Note size',
    hint: 'How big each dot is drawn',
    min: 0.5,
    max: 2.5,
    step: 0.1,
    shown: times,
  },
  {
    key: 'linkLength',
    label: 'Link length',
    hint: 'How far apart linked notes sit',
    min: 20,
    max: 200,
    step: 4,
    shown: (value) => String(value),
  },
  {
    key: 'repel',
    label: 'Push apart',
    hint: 'How hard notes push each other off',
    min: 0.2,
    max: 4,
    step: 0.1,
    shown: times,
  },
  {
    key: 'labelsFrom',
    label: 'Names from zoom',
    hint: 'How close you zoom before names show',
    min: 0.1,
    max: 3,
    step: 0.1,
    shown: (value) => `${Math.round(value * 100)}%`,
  },
];

/** Whatever was stored, with anything missing or out of range back to its usual value. */
export function cleanGraphSettings(stored: unknown): GraphSettings {
  const given = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  const settings = { ...DEFAULT_GRAPH_SETTINGS };
  for (const { key, min, max } of GRAPH_SETTING_CONTROLS) {
    const value = given[key];
    if (typeof value === 'number' && value >= min && value <= max) settings[key] = value;
  }
  return settings;
}

export const isDefaultGraphSettings = (settings: GraphSettings) =>
  GRAPH_SETTING_CONTROLS.every(({ key }) => settings[key] === DEFAULT_GRAPH_SETTINGS[key]);

export function loadGraphSettings(): GraphSettings {
  try {
    return cleanGraphSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_GRAPH_SETTINGS;
  }
}

const KEY_SHUT = 'vault:graph-key-shut';

/** Whether someone has folded the graph's key away. */
export function loadKeyShut(): boolean {
  try {
    return localStorage.getItem(KEY_SHUT) === 'true';
  } catch {
    return false;
  }
}

export function saveKeyShut(shut: boolean): void {
  try {
    localStorage.setItem(KEY_SHUT, String(shut));
  } catch {
    // Private windows and full storage: it just won't be remembered.
  }
}

export function saveGraphSettings(settings: GraphSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private windows and full storage: it just won't be remembered.
  }
}
