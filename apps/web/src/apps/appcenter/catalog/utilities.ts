/** App Center's Utilities category. */
import {
  Archive,
  BookOpen,
  Braces,
  Calculator,
  Clock,
  CloudSun,
  Coffee,
  Eye,
  FileSearch,
  Hash,
  LayoutPanelTop,
  MapPinned,
  Search,
  Smile,
  Timer,
  ZoomIn,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('utilities');

export const UTILITIES: CatalogEntry[] = [
  app('tmux', 'tmux', 'Terminal multiplexer', LayoutPanelTop),
  app('jq', 'jq', 'Slice and filter JSON', Braces),
  app('ripgrep', 'ripgrep', 'Search files recursively, fast', Search, 'rg'),
  app('fd', 'fd', 'A simple, fast alternative to find', FileSearch),
  app('bat', 'bat', 'cat with wings: syntax highlighting', BookOpen),
  app('fzf', 'fzf', 'Command-line fuzzy finder', Search),
  app('tree', 'tree', 'Show folders as a tree', LayoutPanelTop),
  app('ncdu', 'ncdu', 'See what uses disk space', Archive),
  app('mc', 'Midnight Commander', 'Two-pane file manager', LayoutPanelTop),
  app('p7zip', '7-Zip', 'Pack and unpack archives', Archive, '7z'),
  app('gnome-calculator', 'Calculator', 'Everyday and scientific sums', Calculator),
  app('galculator', 'Galculator', 'A scientific calculator', Calculator),
  app('qalculate-gtk', 'Qalculate!', 'A calculator that knows units', Calculator),
  app('kcalc', 'KCalc', 'A scientific calculator from KDE', Calculator),
  app('mate-calc', 'MATE Calculator', 'A simple desktop calculator', Calculator),
  app('kalk', 'Kalk', 'A calculator with history', Calculator),
  app('xcalc', 'XCalc', 'The classic X calculator', Calculator),
  app('gnome-clocks', 'Clocks', 'World clocks, alarms and timers', Clock),
  app('xclock', 'XClock', 'An analogue clock for your desktop', Clock),
  app('gnome-weather', 'Weather', 'The forecast at a glance', CloudSun),
  app('gnome-maps', 'Maps', 'Find places around the world', MapPinned),
  app('gnome-characters', 'Characters', 'Find and copy emoji and symbols', Smile),
  app('gucharmap', 'Character Map', 'Browse every Unicode character', Hash),
  app('kcharselect', 'KCharSelect', 'Pick special characters', Hash),
  app('kteatime', 'KTeaTime', 'A timer for perfectly steeped tea', Coffee),
  app('ktimer', 'KTimer', 'Run commands after a countdown', Timer),
  app('safeeyes', 'Safe Eyes', 'Reminds you to rest your eyes', Eye),
  app('kmag', 'KMag', 'Magnify part of the screen', ZoomIn),
];
