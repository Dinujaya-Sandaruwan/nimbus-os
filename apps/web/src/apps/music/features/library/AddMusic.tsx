/** The ways in for songs: the Add Music button, and the page shown before there are any. */
import { FolderOpen, Plus, Sparkles, UploadCloud } from 'lucide-react';

import { launchApp } from '@/system/launch';

import { Spinner } from '../../shared/ui/Spinner';
import { useDelayed } from '../../shared/usePending';

import { chooseFiles, createSamples, useImportStore } from './importing';
import styles from './AddMusic.module.css';

export function AddMusicButton({ folder, tone }: { folder: string; tone?: 'quiet' }) {
  const importing = useImportStore((s) => s.importing);
  const showing = useDelayed(importing);
  return (
    <button
      type="button"
      className={styles.add}
      data-tone={tone}
      aria-busy={importing}
      onClick={() => {
        if (!importing) chooseFiles(folder);
      }}
    >
      {showing ? <Spinner size={14} /> : <Plus size={14} />}
      {showing ? 'Adding…' : 'Add Music'}
    </button>
  );
}

export function AddMusicPanel({ folder }: { folder: string }) {
  const samples = useImportStore((s) => s.samples);
  return (
    <div className={styles.panel}>
      <UploadCloud size={34} strokeWidth={1.4} />
      <h2>Drop your MP3s here</h2>
      <p>
        Drag songs anywhere into this window, or choose them. They’re copied to your Music folder.
        MP3, AAC, Ogg, Opus, FLAC and WAV all work.
      </p>
      <div className={styles.buttons}>
        <AddMusicButton folder={folder} />
        <button
          type="button"
          className={styles.quiet}
          onClick={() => launchApp('files', { path: folder })}
        >
          <FolderOpen size={14} /> Open Folder
        </button>
        <button
          type="button"
          className={styles.quiet}
          aria-busy={samples !== null}
          onClick={() => createSamples(folder)}
        >
          {samples ? <Spinner size={14} /> : <Sparkles size={14} />}
          {samples ? `Composing ${samples.done}/${samples.total}…` : 'Make Sample Songs'}
        </button>
      </div>
    </div>
  );
}
