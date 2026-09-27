/** App Center's Files category. */
import { Archive, ChartPie, Columns2, Folder, FolderOpen, FolderTree, List } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('files');

export const FILES: CatalogEntry[] = [
  app('thunar', 'Thunar', 'A fast file manager for Xfce', Folder),
  app('pcmanfm', 'PCManFM', 'A very light file manager', FolderOpen),
  app('pcmanfm-qt', 'PCManFM-Qt', 'The Qt edition of PCManFM', FolderOpen),
  app('nautilus', 'Files', 'GNOME’s file manager', Folder),
  app('nemo', 'Nemo', 'The Cinnamon file manager', Folder),
  app('caja', 'Caja', 'The MATE file manager', Folder),
  app('dolphin', 'Dolphin', 'KDE’s file manager', Folder),
  app('spacefm', 'SpaceFM', 'A multi-panel tabbed file manager', Columns2),
  app('xfe', 'Xfe', 'A classic Explorer-style file manager', FolderTree),
  app('krusader', 'Krusader', 'A twin-panel commander for KDE', Columns2),
  app('ranger', 'ranger', 'A Vim-inspired file manager for the terminal', FolderTree),
  app('nnn', 'nnn', 'A tiny, fast terminal file manager', FolderTree),
  app('lf', 'lf', 'A terminal file manager written in Go', FolderTree),
  app('yazi', 'Yazi', 'A blazing fast terminal file manager', FolderTree),
  app('broot', 'broot', 'Navigate big folder trees quickly', FolderTree),
  app('file-roller', 'Archive Manager', 'Open and create zip and tar files', Archive),
  app('engrampa', 'Engrampa', 'An archive manager for MATE', Archive),
  app('xarchiver', 'Xarchiver', 'A light archive manager', Archive),
  app('ark', 'Ark', 'Compress and extract archives', Archive),
  app('eza', 'eza', 'A modern, colourful ls', List, 'eza -la'),
  app('dust', 'dust', 'A more intuitive du', ChartPie),
];
