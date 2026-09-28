import { useRef, useState, type ReactNode } from 'react';

import { Switch } from '@/components/controls/Switch';
import { notify } from '@/stores/notifications';
import { fs } from '@/system/fs';
import { join } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import { plural } from '../components/format';
import { openPodcastsFolder } from '../components/links';
import { PageHeader } from '../components/Page';
import { speedLabel, SPEEDS } from '../components/player-menus';
import { defaultCountry } from '../directory/itunes';
import { APP_ID, checkForEpisodes, reportProblem } from '../library/check';
import { ensureFolder, podcastsFolder } from '../library/downloads';
import { importOpml, toOpml } from '../library/opml';
import { setSpeed } from '../library/playback';
import { changeSettings, useLibrary } from '../library/store';
import styles from '../Pages.module.css';

const SKIPS = [5, 10, 15, 30, 45, 60];
const REFRESH = [
  { minutes: 0, label: 'Never' },
  { minutes: 30, label: 'Every 30 minutes' },
  { minutes: 60, label: 'Every hour' },
  { minutes: 180, label: 'Every 3 hours' },
  { minutes: 360, label: 'Every 6 hours' },
  { minutes: 1440, label: 'Every day' },
];
const COUNTRIES: [string, string][] = [
  ['au', 'Australia'],
  ['br', 'Brazil'],
  ['ca', 'Canada'],
  ['fr', 'France'],
  ['de', 'Germany'],
  ['in', 'India'],
  ['ie', 'Ireland'],
  ['it', 'Italy'],
  ['jp', 'Japan'],
  ['mx', 'Mexico'],
  ['nl', 'Netherlands'],
  ['nz', 'New Zealand'],
  ['sg', 'Singapore'],
  ['za', 'South Africa'],
  ['kr', 'South Korea'],
  ['es', 'Spain'],
  ['lk', 'Sri Lanka'],
  ['se', 'Sweden'],
  ['gb', 'United Kingdom'],
  ['us', 'United States'],
];

function Setting({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.setting}>
      <div>
        {title}
        {detail && <small>{detail}</small>}
      </div>
      {children}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** Writes the followed shows to Subscriptions.opml in the Podcasts folder. */
async function exportSubscriptions(): Promise<void> {
  const shows = Object.values(useLibrary.getState().subscriptions);
  const folder = podcastsFolder();
  const path = join(folder, 'Subscriptions.opml');
  try {
    await ensureFolder(folder);
    await fs.write(path, toOpml(shows));
    notify({
      appId: APP_ID,
      title: 'Subscriptions exported',
      body: `${plural(shows.length, 'show')} saved to Subscriptions.opml in your Podcasts folder.`,
      onClick: () => launchApp('files', { path: folder }),
    });
  } catch (error) {
    reportProblem('Couldn’t export your subscriptions', error);
  }
}

export function SettingsView() {
  const settings = useLibrary((s) => s.settings);
  const count = useLibrary((s) => Object.keys(s.subscriptions).length);
  const file = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const country = settings.country ?? defaultCountry();

  const importFile = async (chosen: File) => {
    setImporting({ done: 0, total: 0 });
    try {
      const result = await importOpml(await chosen.text(), (done, total) =>
        setImporting({ done, total }),
      );
      const failed = result.failed.length ? `, ${result.failed.length} couldn’t be read` : '';
      notify({
        appId: APP_ID,
        title: 'Subscriptions imported',
        body: `Followed ${plural(result.added, 'show')}${result.skipped ? `, ${result.skipped} already followed` : ''}${failed}.`,
      });
    } catch (error) {
      reportProblem('Couldn’t import that file', error);
    } finally {
      setImporting(null);
    }
  };

  const checkNow = () => {
    setChecking(true);
    void checkForEpisodes()
      .then(({ failed }) => {
        if (failed.length)
          reportProblem(
            `Couldn’t check ${plural(failed.length, 'show')}`,
            new Error(failed.map((f) => f.title).join(', ')),
          );
      })
      .finally(() => setChecking(false));
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className={styles.settings}>
        <Group title="PLAYBACK">
          <Setting title="Speed" detail="For every show; change it anytime from the player.">
            <select
              aria-label="Speed"
              value={String(SPEEDS.find((s) => Math.abs(s - settings.rate) < 0.01) ?? 1)}
              onChange={(event) => setSpeed(Number(event.target.value))}
            >
              {SPEEDS.map((speed) => (
                <option key={speed} value={speed}>
                  {speedLabel(speed)}
                </option>
              ))}
            </select>
          </Setting>
          <Setting title="Skip back">
            <select
              aria-label="Skip back"
              value={settings.skipBack}
              onChange={(event) => changeSettings({ skipBack: Number(event.target.value) })}
            >
              {SKIPS.map((s) => (
                <option key={s} value={s}>
                  {s} seconds
                </option>
              ))}
            </select>
          </Setting>
          <Setting title="Skip forward">
            <select
              aria-label="Skip forward"
              value={settings.skipForward}
              onChange={(event) => changeSettings({ skipForward: Number(event.target.value) })}
            >
              {SKIPS.map((s) => (
                <option key={s} value={s}>
                  {s} seconds
                </option>
              ))}
            </select>
          </Setting>
          <Setting title="Continuous playback" detail="Play the next episode in Up Next.">
            <Switch
              label="Continuous playback"
              checked={settings.continuous}
              onChange={(continuous) => changeSettings({ continuous })}
            />
          </Setting>
        </Group>

        <Group title="NEW EPISODES">
          <Setting
            title="Check for new episodes"
            detail="While Podcasts is open. Each show can notify you or download them."
          >
            <select
              aria-label="Check for new episodes"
              value={settings.refreshMinutes}
              onChange={(event) => changeSettings({ refreshMinutes: Number(event.target.value) })}
            >
              {REFRESH.map((r) => (
                <option key={r.minutes} value={r.minutes}>
                  {r.label}
                </option>
              ))}
            </select>
          </Setting>
          <Setting title={`${plural(count, 'show')} followed`}>
            <button
              type="button"
              className={styles.button}
              disabled={checking || !count}
              onClick={checkNow}
            >
              {checking ? 'Checking…' : 'Check Now'}
            </button>
          </Setting>
        </Group>

        <Group title="DOWNLOADS">
          <Setting
            title="Remove played downloads"
            detail="Free up space once you finish an episode."
          >
            <Switch
              label="Remove played downloads"
              checked={settings.deletePlayed}
              onChange={(deletePlayed) => changeSettings({ deletePlayed })}
            />
          </Setting>
          <Setting title="Download folder" detail={`~/${settings.downloadFolder || 'Podcasts'}`}>
            <button type="button" className={styles.button} onClick={openPodcastsFolder}>
              Show in Files
            </button>
          </Setting>
        </Group>

        <Group title="SUBSCRIPTIONS">
          <Setting
            title="Import from another app"
            detail="An OPML file, which most podcast apps can export."
          >
            <input
              ref={file}
              type="file"
              accept=".opml,.xml,text/x-opml,text/xml,application/xml"
              hidden
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = '';
                if (chosen) void importFile(chosen);
              }}
            />
            <button
              type="button"
              className={styles.button}
              disabled={importing !== null}
              onClick={() => file.current?.click()}
            >
              {importing
                ? importing.total
                  ? `Importing ${importing.done}/${importing.total}…`
                  : 'Importing…'
                : 'Import OPML…'}
            </button>
          </Setting>
          <Setting
            title="Export for another app"
            detail="Saves Subscriptions.opml in your Podcasts folder."
          >
            <button
              type="button"
              className={styles.button}
              disabled={!count}
              onClick={() => void exportSubscriptions()}
            >
              Export OPML
            </button>
          </Setting>
        </Group>

        <Group title="DIRECTORY">
          <Setting title="Region" detail="Which country’s charts and search results to show.">
            <select
              aria-label="Region"
              value={country}
              onChange={(event) => changeSettings({ country: event.target.value })}
            >
              {!COUNTRIES.some(([code]) => code === country) && (
                <option value={country}>{country.toUpperCase()}</option>
              )}
              {COUNTRIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </Setting>
        </Group>
      </div>
    </>
  );
}
