/**
 * The settings a real Obsidian vault keeps in .obsidian. They're read as written
 * there and never changed, and any that are missing or damaged fall back to what
 * Obsidian itself would do. The index skips dot folders, so these are read directly.
 */
import { decodeNote } from './decode';
import type { VaultIo } from './types';

export interface DailySettings {
  folder: string;
  /** Moment-style date format, which can hold folders of its own. */
  format: string;
  /** The template's path from the vault's root, or '' for none. */
  template: string;
}

export interface GraphColorGroup {
  query: string;
  /** As CSS. */
  color: string;
}

export interface VaultSettings {
  alwaysUpdateLinks: boolean;
  templatesFolder: string;
  /** How {{date}} and {{time}} are written when a template doesn't say. */
  templateDateFormat: string;
  templateTimeFormat: string;
  daily: DailySettings;
  graphGroups: GraphColorGroup[];
}

export const DEFAULT_DAILY_FORMAT = 'YYYY-MM-DD';

export const DEFAULT_SETTINGS: VaultSettings = {
  alwaysUpdateLinks: true,
  templatesFolder: 'Templates',
  templateDateFormat: DEFAULT_DAILY_FORMAT,
  templateTimeFormat: 'HH:mm',
  daily: { folder: '', format: DEFAULT_DAILY_FORMAT, template: '' },
  graphGroups: [],
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** "/Journals/Daily/" and "Journals/Daily" mean the same folder. */
const cleanPath = (value: unknown): string =>
  text(value)
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');

function dailyFrom(source: unknown): DailySettings | null {
  if (!isObject(source)) return null;
  return {
    folder: cleanPath(source.folder),
    format: text(source.format).trim() || DEFAULT_DAILY_FORMAT,
    template: cleanPath(source.template),
  };
}

/** Obsidian stores a colour as one number, 0xRRGGBB, with alpha alongside. */
function colorFrom(source: unknown): string | null {
  if (!isObject(source) || typeof source.rgb !== 'number') return null;
  const hex = (source.rgb & 0xffffff).toString(16).padStart(6, '0');
  const alpha = typeof source.a === 'number' ? Math.max(0, Math.min(1, source.a)) : 1;
  return alpha < 1
    ? `rgb(${parseInt(hex.slice(0, 2), 16)} ${parseInt(hex.slice(2, 4), 16)} ${parseInt(hex.slice(4), 16)} / ${alpha})`
    : `#${hex}`;
}

function groupsFrom(source: unknown): GraphColorGroup[] {
  if (!isObject(source) || !Array.isArray(source.colorGroups)) return [];
  return source.colorGroups.flatMap((group: unknown) => {
    if (!isObject(group)) return [];
    const query = text(group.query).trim();
    const color = colorFrom(group.color);
    return query && color ? [{ query, color }] : [];
  });
}

export async function readVaultSettings(io: VaultIo, root: string): Promise<VaultSettings> {
  const read = async (name: string): Promise<unknown> => {
    try {
      const decoded = decodeNote(await io.read(`${root}/.obsidian/${name}`));
      return decoded ? (JSON.parse(decoded.text) as unknown) : null;
    } catch {
      // Missing or half-written: treated as if it hadn't been set.
      return null;
    }
  };
  const [app, templates, dailyNotes, periodic, plugins, graph] = await Promise.all([
    read('app.json'),
    read('templates.json'),
    read('daily-notes.json'),
    read('plugins/periodic-notes/data.json'),
    read('community-plugins.json'),
    read('graph.json'),
  ]);

  // Periodic Notes takes over daily notes when it's on, so its settings come first.
  const usesPeriodic = !Array.isArray(plugins) || plugins.includes('periodic-notes');
  const periodicDaily = usesPeriodic && isObject(periodic) ? periodic.daily : null;
  const daily =
    (isObject(periodicDaily) && periodicDaily.enabled === true ? dailyFrom(periodicDaily) : null) ??
    dailyFrom(dailyNotes) ??
    DEFAULT_SETTINGS.daily;

  return {
    alwaysUpdateLinks: !(isObject(app) && app.alwaysUpdateLinks === false),
    templatesFolder:
      (isObject(templates) && cleanPath(templates.folder)) || DEFAULT_SETTINGS.templatesFolder,
    templateDateFormat:
      (isObject(templates) && text(templates.dateFormat).trim()) ||
      DEFAULT_SETTINGS.templateDateFormat,
    templateTimeFormat:
      (isObject(templates) && text(templates.timeFormat).trim()) ||
      DEFAULT_SETTINGS.templateTimeFormat,
    daily,
    graphGroups: groupsFrom(graph),
  };
}
