import { decodeNote } from '../../shared/decode';
import { fileName, isNote } from '../../shared/resolve';
import type { DailySettings } from '../../shared/settings';
import type { VaultIo } from '../../shared/types';

import { applyTemplate } from './apply';
import { formatMoment } from './moment';

/** Today's note's place in the vault, which the date format can spread over folders. */
export function dailyPath(daily: DailySettings, now: Date): string {
  const name = `${formatMoment(now, daily.format)}.md`;
  return daily.folder ? `${daily.folder}/${name}` : name;
}

export interface TodayNote {
  rel: string;
  /** What to create it with; null when it's already there. */
  create: string | null;
}

/** Works out today's note, and its text from the template if it has yet to be made. */
export async function prepareToday(
  io: Pick<VaultIo, 'stat' | 'read'>,
  root: string,
  daily: DailySettings,
  now: Date,
): Promise<TodayNote> {
  const rel = dailyPath(daily, now);
  if (await io.stat(`${root}/${rel}`)) return { rel, create: null };
  let template = '';
  if (daily.template) {
    const path = isNote(daily.template) ? daily.template : `${daily.template}.md`;
    try {
      template = decodeNote(await io.read(`${root}/${path}`))?.text ?? '';
    } catch {
      // A template that's moved shouldn't stop the day's note: it just starts empty.
    }
  }
  return {
    rel,
    create: applyTemplate(template, {
      title: fileName(rel).replace(/\.md$/i, ''),
      now,
      dateFormat: daily.format,
    }),
  };
}
