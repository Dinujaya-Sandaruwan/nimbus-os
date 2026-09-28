/**
 * The `.montage` file: the project as JSON, with the Timeline tabs that were
 * open and where each was scrolled to, so a project reopens as it was left.
 * Media stays where it is on disk; the file only points at it.
 */
import { createProject } from './create';
import type { Id, Project, ProjectItem, ProjectSettings } from './types';

const FORMAT = 'nimbus-montage';
const VERSION = 1;

export const PROJECT_EXTENSION = 'montage';

/** Where a sequence's Timeline was left. */
export interface SavedView {
  playhead: number;
  zoom: number;
  scroll: number;
}

export interface ProjectSession {
  openSequences: Id[];
  activeSequenceId: Id | null;
  views: Record<Id, SavedView>;
}

export interface ProjectFile {
  project: Project;
  session: ProjectSession;
}

export function serializeProject({ project, session }: ProjectFile): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, project, session });
}

export class ProjectFileError extends Error {}

const damaged = () => new ProjectFileError('The project file is damaged.');

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const KINDS = new Set<ProjectItem['kind']>(['bin', 'media', 'generated', 'sequence']);

function readItem(id: string, value: unknown): ProjectItem {
  if (!isObject(value) || value.id !== id || typeof value.name !== 'string') throw damaged();
  if (!KINDS.has(value.kind as ProjectItem['kind'])) throw damaged();
  if (
    value.kind === 'sequence' &&
    (!Array.isArray(value.videoTracks) || !Array.isArray(value.audioTracks))
  )
    throw damaged();
  // Projects saved before captions have no caption tracks.
  if (value.kind === 'sequence' && !Array.isArray(value.captionTracks))
    return { ...value, captionTracks: [] } as unknown as ProjectItem;
  return value as unknown as ProjectItem;
}

function readSettings(value: unknown): ProjectSettings {
  const settings = { ...createProject().settings };
  if (!isObject(value)) return settings;
  for (const key of Object.keys(settings) as (keyof ProjectSettings)[]) {
    const given = value[key];
    if (typeof given === 'number' && Number.isFinite(given) && given > 0) settings[key] = given;
  }
  return settings;
}

function readSession(value: unknown, project: Project): ProjectSession {
  const isSequence = (id: unknown): id is Id =>
    typeof id === 'string' && project.items[id]?.kind === 'sequence';
  const session: ProjectSession = { openSequences: [], activeSequenceId: null, views: {} };
  if (!isObject(value)) return session;
  if (Array.isArray(value.openSequences))
    session.openSequences = [...new Set(value.openSequences.filter(isSequence))];
  if (isSequence(value.activeSequenceId) && session.openSequences.includes(value.activeSequenceId))
    session.activeSequenceId = value.activeSequenceId;
  else session.activeSequenceId = session.openSequences[0] ?? null;
  if (isObject(value.views)) {
    for (const [id, view] of Object.entries(value.views)) {
      if (!isSequence(id) || !isObject(view)) continue;
      const { playhead, zoom, scroll } = view;
      if (
        typeof playhead === 'number' &&
        typeof zoom === 'number' &&
        typeof scroll === 'number' &&
        [playhead, zoom, scroll].every(Number.isFinite) &&
        zoom > 0
      )
        session.views[id] = { playhead: Math.max(0, playhead), zoom, scroll: Math.max(0, scroll) };
    }
  }
  return session;
}

/** Reads a `.montage` file; throws a ProjectFileError saying what's wrong. */
export function parseProject(text: string): ProjectFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProjectFileError('This file isn’t a Montage project.');
  }
  if (!isObject(data) || data.format !== FORMAT)
    throw new ProjectFileError('This file isn’t a Montage project.');
  if (typeof data.version !== 'number' || data.version > VERSION)
    throw new ProjectFileError('This project was saved by a newer version of Montage.');
  const saved = data.project;
  if (!isObject(saved) || !isObject(saved.items)) throw damaged();
  const items: Record<Id, ProjectItem> = {};
  for (const [id, item] of Object.entries(saved.items)) items[id] = readItem(id, item);
  for (const item of Object.values(items))
    if (item.binId !== null && items[item.binId]?.kind !== 'bin') throw damaged();
  const project: Project = { version: 1, items, settings: readSettings(saved.settings) };
  return { project, session: readSession(data.session, project) };
}
