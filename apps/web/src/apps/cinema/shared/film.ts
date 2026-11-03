/** What's known about a film before it plays: where it is and what the pack says about it. */
import { fs } from '@/system/fs';
import { basename, dirname, join } from '@/system/fs/paths';

export interface Chapter {
  title: string;
  start: number;
}

export interface Previews {
  interval: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  sheets: number;
}

/** Written beside a film by tools/image/scripts/pack-videos.mjs. Ordinary videos have none. */
export interface FilmMeta {
  title: string;
  duration: number;
  width: number;
  height: number;
  codec: string;
  chapters: Chapter[];
  previews: Previews | null;
}

/** Something to play: a file in the machine, or one from the computer. */
export interface FilmSource {
  /** The key its place is saved under. */
  id: string;
  title: string;
  path: string | null;
  file: File | null;
}

const stem = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

export const filmOfPath = (path: string): FilmSource => ({
  id: path,
  title: stem(basename(path)),
  path,
  file: null,
});

export const filmOfFile = (file: File): FilmSource => ({
  id: `file:${file.name}:${file.size}`,
  title: stem(file.name),
  path: null,
  file,
});

const metaPath = (path: string, suffix: string) =>
  join(dirname(path), '.meta', `${stem(basename(path))}${suffix}`);

export const posterPath = (path: string) => metaPath(path, '.jpg');
export const backdropPath = (path: string) => metaPath(path, '.backdrop.jpg');
export const sheetPath = (path: string, index: number) => metaPath(path, `.sheet-${index}.jpg`);

/** Rippers often leave a chapter's start time as its name, which says nothing the clock doesn't. */
const TIMECODE_NAME = /^\d{1,2}:\d{2}:\d{2}([.,]\d+)?$/;

/** Numbers chapters whose name is only a timecode. */
export function nameChapters(chapters: Chapter[]): Chapter[] {
  return chapters.map((chapter, index) =>
    TIMECODE_NAME.test(chapter.title.trim())
      ? { ...chapter, title: `Chapter ${index + 1}` }
      : chapter,
  );
}

/** A film's facts, or null for a video that wasn't packed. */
export async function readMeta(path: string): Promise<FilmMeta | null> {
  try {
    const meta = JSON.parse(await fs.readText(metaPath(path, '.json'))) as FilmMeta;
    return { ...meta, chapters: nameChapters(meta.chapters) };
  } catch {
    return null;
  }
}

/** A picture in the machine as something an <img> can show, or null if it isn't there. */
export async function pictureUrl(path: string): Promise<string | null> {
  try {
    return URL.createObjectURL(new Blob([await fs.read(path)], { type: 'image/jpeg' }));
  } catch {
    return null;
  }
}

/** Where a small preview picture is on its sheet, for the time asked about. */
export function previewAt(
  previews: Previews,
  time: number,
): { sheet: number; x: number; y: number } {
  const { interval, cols, rows, sheets } = previews;
  const index = Math.max(0, Math.floor(time / interval));
  const sheet = Math.min(sheets - 1, Math.floor(index / (cols * rows)));
  const inSheet = Math.min(index - sheet * cols * rows, cols * rows - 1);
  return { sheet, x: inSheet % cols, y: Math.floor(inSheet / cols) };
}
