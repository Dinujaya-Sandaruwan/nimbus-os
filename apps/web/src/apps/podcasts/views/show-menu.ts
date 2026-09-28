/** The actions offered on a show, in its context and "more" menus. */
import type { MenuEntry } from '@/shell/menu/types';
import { confirm } from '@/stores/dialogs';
import { launchApp } from '@/system/launch';

import { APP_ID, reportProblem } from '../library/check';
import { showFolder } from '../library/downloads';
import { refreshSubscriptions } from '../library/refresh';
import { unsubscribe, updateSubscription, useLibrary, type ShowInfo } from '../library/store';

const copy = (text: string) => void navigator.clipboard.writeText(text).catch(() => undefined);

/** Asks before unfollowing, since the show's settings go with it. */
export async function confirmUnfollow(show: ShowInfo): Promise<void> {
  const ok = await confirm({
    title: `Unfollow “${show.title}”?`,
    message: 'Its new episodes will no longer appear on Home. Downloaded episodes are kept.',
    confirmLabel: 'Unfollow',
    destructive: true,
    appId: APP_ID,
  });
  if (ok) unsubscribe(show.feedUrl);
}

export function showMenu(show: ShowInfo, extra: MenuEntry[] = []): MenuEntry[] {
  const state = useLibrary.getState();
  const subscription = state.subscriptions[show.feedUrl];
  const hasDownloads = Object.keys(state.downloads).some((key) =>
    key.startsWith(`${show.feedUrl}#`),
  );
  const entries: MenuEntry[] = [...extra];
  if (subscription) {
    entries.push(
      {
        label: 'Check for New Episodes',
        onSelect: () =>
          void refreshSubscriptions({ feedUrls: [show.feedUrl] }).then(({ failed }) => {
            if (failed[0]) reportProblem(`Couldn’t check “${show.title}”`, failed[0].error);
          }),
      },
      {
        label: 'Notify About New Episodes',
        checked: subscription.notify,
        onSelect: () => updateSubscription(show.feedUrl, { notify: !subscription.notify }),
      },
      {
        label: 'Download New Episodes',
        checked: subscription.autoDownload,
        onSelect: () =>
          updateSubscription(show.feedUrl, { autoDownload: !subscription.autoDownload }),
      },
      { type: 'separator' },
    );
  }
  if (hasDownloads) {
    entries.push({
      label: 'Show Downloads in Files',
      onSelect: () => launchApp('files', { path: showFolder(show.title) }),
    });
  }
  entries.push({ label: 'Copy Feed Address', onSelect: () => copy(show.feedUrl) });
  if (subscription) {
    entries.push(
      { type: 'separator' },
      { label: 'Unfollow', danger: true, onSelect: () => void confirmUnfollow(show) },
    );
  }
  return entries;
}
