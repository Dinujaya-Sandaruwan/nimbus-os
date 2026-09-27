/** App Center's System category. */
import { Activity, Cpu, FileSearch, Sparkles } from 'lucide-react';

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
];
