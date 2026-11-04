/** The fixed places in Music, in the order the sidebar and the ⌥ number keys use. */
import { Clock3, Disc3, FolderHeart, Heart, ListMusic, MicVocal, Music2 } from 'lucide-react';

export const SECTIONS = [
  { kind: 'driving', label: 'My Playlist', icon: ListMusic, group: 'listen' },
  { kind: 'mine', label: 'My Music', icon: FolderHeart, group: 'listen' },
  { kind: 'songs', label: 'Songs', icon: Music2, group: 'library' },
  { kind: 'albums', label: 'Albums', icon: Disc3, group: 'library' },
  { kind: 'artists', label: 'Artists', icon: MicVocal, group: 'library' },
  { kind: 'favourites', label: 'Favourites', icon: Heart, group: 'library' },
  { kind: 'recents', label: 'Recently Played', icon: Clock3, group: 'library' },
] as const;
