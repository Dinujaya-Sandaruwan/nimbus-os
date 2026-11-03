/** The Music app: what songs there are, handed to the shell that shows them. */
import { useMemo } from 'react';

import { useSessionStore } from '@/stores/session';

import type { AppProps } from '../types';

import './app/engine';
import { Shell } from './app/Shell';
import { drivingTracks } from './features/driving/playlist';
import { useMusicLibrary } from './features/library/library';
import { CatalogueContext, type Catalogue } from './shared/catalogue';

export default function MusicApp({ args }: AppProps) {
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const library = useMusicLibrary(home);
  const catalogue = useMemo<Catalogue>(() => {
    const all = [...drivingTracks, ...library.tracks];
    return {
      all,
      driving: drivingTracks,
      local: library.tracks,
      byPath: new Map(all.map((track) => [track.path, track])),
      folder: library.folder,
      loading: library.loading,
    };
  }, [library.tracks, library.folder, library.loading]);

  return (
    <CatalogueContext.Provider value={catalogue}>
      <Shell args={args} />
    </CatalogueContext.Provider>
  );
}
