import { launchApp } from '@/system/launch';

import { reportProblem } from '../library/check';
import { ensureFolder, podcastsFolder } from '../library/downloads';

/** Opens a link from show notes in the Web app. */
export function openLink(href: string): void {
  launchApp('web', { url: href });
}

/** Shows the downloads folder in Files, making it first if nothing was downloaded yet. */
export function openPodcastsFolder(): void {
  const folder = podcastsFolder();
  ensureFolder(folder).then(
    () => launchApp('files', { path: folder }),
    (error: unknown) => reportProblem('Couldn’t open the Podcasts folder', error),
  );
}
