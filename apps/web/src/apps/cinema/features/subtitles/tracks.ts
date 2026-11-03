/** Which subtitle files belong to a film, and what to call them. */
import { fs, type FileEntry } from '@/system/fs';
import { basename, dirname, join } from '@/system/fs/paths';

import { decodeSubtitles, parseSubtitles, type Cue } from './parse';

export interface SubtitleSource {
  id: string;
  label: string;
  /** BCP 47 language, when the file's name gives one. */
  language: string | null;
  /** Made by a model, not a person: the menu says so. */
  machine: boolean;
  /** Where it's read from in the machine, unless it was dropped in. */
  path: string | null;
  /** Lines already read, for a file dropped from the computer. */
  cues: Cue[] | null;
  /** The name of a file added by hand, to tell it from a track with the same language. */
  fileName?: string;
}

const SUBTITLE_FILE = /\.(srt|vtt|ass|ssa)$/i;

const LANGUAGES: Record<string, { label: string; language: string }> = {
  en: { label: 'English', language: 'en' },
  eng: { label: 'English', language: 'en' },
  english: { label: 'English', language: 'en' },
  si: { label: 'Sinhala', language: 'si' },
  sin: { label: 'Sinhala', language: 'si' },
  sinhala: { label: 'Sinhala', language: 'si' },
  sinhalese: { label: 'Sinhala', language: 'si' },
};

/** A positive delay holds each line back, so the words say which way the lines moved. */
export function delayLabel(delay: number): string {
  if (Math.abs(delay) < 0.005) return 'In sync';
  return `${Math.abs(delay).toFixed(2)} s ${delay > 0 ? 'later' : 'earlier'}`;
}

export function isSubtitleFile(name: string): boolean {
  return SUBTITLE_FILE.test(name);
}

export function stemOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** What a subtitle file is for this film, from its name, or null if it's another film's. */
export function sourceFromName(
  name: string,
  path: string,
  filmStem: string,
): SubtitleSource | null {
  if (!isSubtitleFile(name) || !name.startsWith(filmStem)) return null;
  const rest = stemOf(name).slice(filmStem.length);
  if (rest && !/^[\s._-]/.test(rest)) return null;
  const words = rest
    .toLowerCase()
    .split(/[\s._-]+/)
    .filter(Boolean);
  const known = words.map((word) => LANGUAGES[word]).find(Boolean);
  const machine = words.includes('machine');
  const label = known?.label ?? (rest.replace(/^[\s._-]+/, '') || 'Subtitles');
  return {
    id: path,
    label: machine ? `${label} (machine translation)` : label,
    language: known?.language ?? null,
    machine,
    path,
    cues: null,
  };
}

/** Finest first: a language a person wrote before the same one from a model, then by name. */
export function sortSources(sources: SubtitleSource[]): SubtitleSource[] {
  return [...sources].sort(
    (a, b) => Number(a.machine) - Number(b.machine) || a.label.localeCompare(b.label),
  );
}

async function listOrNothing(path: string): Promise<FileEntry[]> {
  try {
    return await fs.list(path);
  } catch {
    return [];
  }
}

/** Subtitles beside a film and in a Subtitles folder beside it. */
export async function findSubtitles(filmPath: string): Promise<SubtitleSource[]> {
  const folder = dirname(filmPath);
  const stem = stemOf(basename(filmPath));
  const [here, inFolder] = await Promise.all([
    listOrNothing(folder),
    listOrNothing(join(folder, 'Subtitles')),
  ]);
  const found = [...here, ...inFolder]
    .map((entry) => sourceFromName(entry.name, entry.path, stem))
    .filter((source): source is SubtitleSource => source !== null);
  return sortSources(found);
}

/** The lines of a subtitle source, from the machine if they aren't here yet. */
export async function readCues(source: SubtitleSource): Promise<Cue[]> {
  if (source.cues) return source.cues;
  if (!source.path) return [];
  return parseSubtitles(decodeSubtitles(await fs.read(source.path)));
}

/** What the end of a file's name says about it: "Some Film.en" is English, "Notes" is just Notes. */
export function describeName(name: string): {
  label: string;
  language: string | null;
  machine: boolean;
} {
  const stem = stemOf(name);
  const words = stem.toLowerCase().split(/[\s._-]+/);
  const machine = words.at(-1) === 'machine';
  const known = LANGUAGES[words.at(machine ? -2 : -1) ?? ''];
  const label = known?.label ?? stem;
  return {
    label: machine ? `${label} (machine translation)` : label,
    language: known?.language ?? null,
    machine,
  };
}

const SINHALA = /[\u0D80-\u0DFF]/;

/** A subtitle file dropped or picked from the computer. */
export async function sourceFromFile(file: File): Promise<SubtitleSource> {
  const cues = parseSubtitles(decodeSubtitles(new Uint8Array(await file.arrayBuffer())));
  const named = describeName(file.name);
  // The name often says nothing, but the lines do, and Sinhala needs its line height.
  const inSinhala = !named.language && cues.slice(0, 40).some((cue) => SINHALA.test(cue.text));
  return {
    id: `file:${file.name}:${file.size}:${file.lastModified}`,
    ...named,
    language: inSinhala ? 'si' : named.language,
    path: null,
    cues,
    fileName: stemOf(file.name),
  };
}

/** A subtitle file from elsewhere in the machine, say dragged from Files. */
export function sourceFromPath(path: string): SubtitleSource {
  const name = basename(path);
  return { id: path, ...describeName(name), path, cues: null, fileName: stemOf(name) };
}

/** A file added by hand, named after the file if the list already has that label. */
export function withDistinctLabel(source: SubtitleSource, known: SubtitleSource[]): SubtitleSource {
  const taken = known.some((other) => other.id !== source.id && other.label === source.label);
  if (!taken || !source.fileName) return source;
  return { ...source, label: `${source.label} (${source.fileName})` };
}

/** The source to show beside `first`, from the language wanted. It never repeats the first. */
export function secondSource(
  sources: SubtitleSource[],
  wanted: string,
  first: SubtitleSource | null,
): SubtitleSource | null {
  return sources.find((source) => source.language === wanted && source.id !== first?.id) ?? null;
}
