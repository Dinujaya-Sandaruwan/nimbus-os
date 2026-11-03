/** Which page shows for where the listener is. */
import { DrivingView } from '../features/driving/DrivingView';
import {
  AlbumsView,
  AlbumView,
  ArtistsView,
  ArtistView,
  FavouritesView,
  MineView,
  RecentsView,
  SearchResults,
  SongsView,
} from '../features/library/LibraryViews';
import { PlaylistView } from '../features/playlists/PlaylistView';
import { useNavStore, type View } from '../shared/nav';

function Page({ view }: { view: View }) {
  switch (view.kind) {
    case 'driving':
      return <DrivingView />;
    case 'mine':
      return <MineView />;
    case 'songs':
      return <SongsView />;
    case 'albums':
      return <AlbumsView />;
    case 'album':
      return <AlbumView albumKey={view.key} />;
    case 'artists':
      return <ArtistsView />;
    case 'artist':
      return <ArtistView name={view.name} />;
    case 'favourites':
      return <FavouritesView />;
    case 'recents':
      return <RecentsView />;
    case 'playlist':
      return <PlaylistView id={view.id} />;
  }
}

export function Views({ className }: { className: string | undefined }) {
  const view = useNavStore((s) => s.view);
  const query = useNavStore((s) => s.query.trim());
  // A new key per page starts each one at its top.
  return (
    <div key={query ? 'search' : JSON.stringify(view)} className={className}>
      {query ? <SearchResults query={query} /> : <Page view={view} />}
    </div>
  );
}
