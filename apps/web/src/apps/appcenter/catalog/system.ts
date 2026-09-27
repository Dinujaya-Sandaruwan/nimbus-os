/** App Center's System category. */
import {
  Activity,
  ChartPie,
  Cpu,
  FileSearch,
  Flower2,
  Gauge,
  HardDrive,
  LayoutGrid,
  List,
  Settings2,
  Sparkles,
  SquareTerminal,
  Tv,
  Type,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('system');

export const SYSTEM: CatalogEntry[] = [
  app('htop', 'htop', 'Interactive process viewer', Activity),
  app('btop', 'btop', 'Beautiful resource monitor', Activity),
  app('fastfetch', 'Fastfetch', 'Show system information in style', Sparkles),
  app('lsof', 'lsof', 'List open files', FileSearch),
  app('strace', 'strace', 'Trace system calls', Cpu),
  app('gnome-system-monitor', 'System Monitor', 'See processes and resource use', Activity),
  app('xfce4-taskmanager', 'Task Manager', 'A simple task manager', Activity),
  app(
    'mate-system-monitor',
    'MATE System Monitor',
    'Processes, resources and file systems',
    Activity,
  ),
  app('plasma-systemmonitor', 'Plasma System Monitor', 'Monitor your system with KDE', Gauge),
  app('gnome-disk-utility', 'Disks', 'Manage drives and disk images', HardDrive),
  app('gparted', 'GParted', 'Edit disk partitions', HardDrive),
  app('baobab', 'Disk Usage Analyzer', 'See what fills your disk', ChartPie),
  app('filelight', 'Filelight', 'Disk usage as rings', ChartPie),
  app('dconf-editor', 'dconf Editor', 'Browse low-level app settings', Settings2),
  app('font-manager', 'Font Manager', 'Install and organise fonts', Type),
  app('xterm', 'XTerm', 'The standard X terminal', SquareTerminal),
  app('rxvt-unicode', 'rxvt-unicode', 'A light terminal with Unicode', SquareTerminal, 'urxvt'),
  app('st', 'st', 'The simple terminal', SquareTerminal),
  app('sakura', 'Sakura', 'A terminal with tabs and little else', Flower2),
  app('lxterminal', 'LXTerminal', 'A light terminal from LXDE', SquareTerminal),
  app('xfce4-terminal', 'Xfce Terminal', 'A modern terminal for Xfce', SquareTerminal),
  app('mate-terminal', 'MATE Terminal', 'The MATE terminal', SquareTerminal),
  app('gnome-terminal', 'GNOME Terminal', 'The classic GNOME terminal', SquareTerminal),
  app('konsole', 'Konsole', 'KDE’s terminal', SquareTerminal),
  app('qterminal', 'QTerminal', 'A light Qt terminal', SquareTerminal),
  app('terminator', 'Terminator', 'Many terminals in one window', LayoutGrid),
  app('cool-retro-term', 'cool-retro-term', 'A terminal that looks like an old CRT', Tv),
  app('glances', 'Glances', 'An at-a-glance system monitor', Gauge),
  app('bottom', 'bottom', 'A graphical process and system monitor', Activity, 'btm'),
  app('procs', 'procs', 'A modern replacement for ps', List),
];
