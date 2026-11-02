import { fs } from '@/system/fs';
import { basename, join } from '@/system/fs/paths';

import { isDeckFile, isTemplate, type DeckFormats, type OpenedDeck } from './formats';
import { useRecentFiles } from './recent';

const MAX_BYTES = 256 * 1024 * 1024;

/** Why a file couldn't be opened, in PowerPoint's words. */
export class OpenProblem extends Error {
  constructor(
    readonly title: string,
    message: string,
  ) {
    super(message);
    this.name = 'OpenProblem';
  }
}

export const documentsFolder = (): string => join(fs.home(), 'Documents');

export async function loadDeck(path: string, formats: DeckFormats): Promise<OpenedDeck> {
  const name = basename(path);
  const entry = await fs.stat(path);
  if (!entry)
    throw new OpenProblem(
      `Sorry, we couldn’t find ‘${name}’.`,
      'Is it possible it was moved, renamed or deleted?',
    );
  if (!isDeckFile(name))
    throw new OpenProblem(
      `Slides cannot open the file ‘${name}’.`,
      'The file format or file extension is not valid. Slides opens .pptx, .potx and .ppsx files.',
    );
  if (entry.size > MAX_BYTES)
    throw new OpenProblem(`‘${name}’ is too large to open.`, 'Slides opens files of up to 256 MB.');
  let opened: OpenedDeck;
  try {
    opened = await formats.read(await fs.read(path));
  } catch (error) {
    throw new OpenProblem(
      `Slides found a problem with the content in ‘${name}’.`,
      `${error instanceof Error ? error.message : String(error)} The file may be damaged.`,
    );
  }
  if (!isTemplate(name)) useRecentFiles.getState().used(path);
  return opened;
}

/** The name and path a file opens under: a template's is a new, unsaved presentation's. */
export function openedAs(path: string): { path: string | null; name: string } {
  const name = basename(path);
  if (isTemplate(name)) return { path: null, name: `${name.replace(/\.[^./]+$/, '')}1` };
  return { path, name };
}

export function describeProblem(error: unknown, path: string): { title: string; message: string } {
  if (error instanceof OpenProblem) return { title: error.title, message: error.message };
  return {
    title: `‘${basename(path)}’ couldn’t be opened.`,
    message: error instanceof Error ? error.message : String(error),
  };
}
