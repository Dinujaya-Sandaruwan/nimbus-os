/** App Center's Multimedia category. */
import {
  AudioWaveform,
  Candy,
  Cherry,
  Clapperboard,
  Drum,
  Film,
  ImageIcon,
  ListMusic,
  MonitorPlay,
  Music,
  Music2,
  Music4,
  Piano,
  Play,
  Podcast,
  SlidersVertical,
  TrafficCone,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('multimedia');

export const MULTIMEDIA: CatalogEntry[] = [
  app('ffmpeg', 'FFmpeg', 'Convert and process audio and video', Clapperboard),
  app('imagemagick', 'ImageMagick', 'Edit and convert images', ImageIcon, 'magick'),
  app('sox', 'SoX', 'The Swiss Army knife of audio', Music),
  app('mpg123', 'mpg123', 'Fast MP3 player', Music),
  app('vlc', 'VLC', 'Plays almost any audio or video', TrafficCone),
  app('mpv', 'mpv', 'A minimal, powerful media player', Play),
  app('celluloid', 'Celluloid', 'A friendly front end for mpv', Film),
  app('totem', 'Videos', 'Watch movies in GNOME', Film),
  app('haruna', 'Haruna', 'A video player built on mpv', MonitorPlay),
  app('dragon', 'Dragon Player', 'A simple video player', MonitorPlay),
  app('parole', 'Parole', 'A modern media player for Xfce', Play),
  app('audacious', 'Audacious', 'A lightweight, Winamp-style music player', Music),
  app('rhythmbox', 'Rhythmbox', 'Organise and play your music', ListMusic),
  app('strawberry', 'Strawberry', 'A music player for collectors', Cherry),
  app('lollypop', 'Lollypop', 'A modern music player', Candy),
  app('elisa', 'Elisa', 'A simple music player', Music2),
  app('gnome-music', 'Music', 'Play your music in GNOME', Music),
  app('deadbeef', 'DeaDBeeF', 'A modular music player', Music4),
  app('cmus', 'cmus', 'A fast music player for the terminal', Music),
  app('moc', 'MOC', 'Music on Console', Music, 'mocp'),
  app('gnome-podcasts', 'Podcasts', 'Listen to your favourite shows', Podcast),
  app('gpodder', 'gPodder', 'Download and play podcasts', Podcast),
  app('kasts', 'Kasts', 'A podcast player for KDE', Podcast),
  app('audacity', 'Audacity', 'Record and edit audio', AudioWaveform),
  app('lmms', 'LMMS', 'Make music with beats and synths', Piano),
  app('ardour', 'Ardour', 'Record, mix and master', SlidersVertical),
  app('hydrogen', 'Hydrogen', 'A pattern-based drum machine', Drum),
];
