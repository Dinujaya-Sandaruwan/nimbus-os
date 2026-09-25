/**
 * The curated side of App Center: categories and well-known packages with
 * friendlier names. Everything else in the repositories is still reachable
 * through search; entries missing from the configured repositories are
 * simply not shown.
 */
import {
  Activity,
  Archive,
  BookOpen,
  Braces,
  Calculator,
  Clapperboard,
  Code2,
  Cpu,
  Database,
  Download,
  FileSearch,
  FlaskConical,
  Gamepad2,
  Gem,
  GitBranch,
  Globe,
  Hammer,
  Hexagon,
  ImageIcon,
  KeyRound,
  LayoutPanelTop,
  LineChart,
  MessagesSquare,
  Music,
  Network,
  PenLine,
  Radar,
  Search,
  Sparkles,
  SquareTerminal,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type CategoryId =
  | 'developer'
  | 'editors'
  | 'utilities'
  | 'internet'
  | 'games'
  | 'multimedia'
  | 'science'
  | 'system';

export interface Category {
  id: CategoryId;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Hue for the category's artwork. */
  hue: number;
}

export const CATEGORIES: Category[] = [
  {
    id: 'developer',
    title: 'Developer Tools',
    description: 'Languages, compilers and version control',
    icon: Code2,
    hue: 222,
  },
  {
    id: 'editors',
    title: 'Editors',
    description: 'Text editors for the terminal',
    icon: PenLine,
    hue: 268,
  },
  {
    id: 'utilities',
    title: 'Utilities',
    description: 'Small tools that make the shell nicer',
    icon: Wrench,
    hue: 30,
  },
  {
    id: 'internet',
    title: 'Internet',
    description: 'Browsers, chat and downloads',
    icon: Globe,
    hue: 190,
  },
  { id: 'games', title: 'Games', description: 'Fun in the terminal', icon: Gamepad2, hue: 330 },
  {
    id: 'multimedia',
    title: 'Multimedia',
    description: 'Audio, video and images',
    icon: Clapperboard,
    hue: 0,
  },
  {
    id: 'science',
    title: 'Science & Math',
    description: 'Calculators, plotting and analysis',
    icon: FlaskConical,
    hue: 150,
  },
  {
    id: 'system',
    title: 'System',
    description: 'Monitoring and diagnostics',
    icon: Cpu,
    hue: 250,
  },
];

export interface CatalogEntry {
  /** The apk package name. */
  name: string;
  title: string;
  summary: string;
  category: CategoryId;
  icon: LucideIcon;
  /** What to run in Terminal to open it, when it is not the package name. */
  command?: string;
}

const entry = (
  name: string,
  title: string,
  summary: string,
  category: CategoryId,
  icon: LucideIcon,
  command?: string,
): CatalogEntry => ({ name, title, summary, category, icon, command });

export const CATALOG: CatalogEntry[] = [
  entry('git', 'Git', 'Distributed version control', 'developer', GitBranch),
  entry('python3', 'Python', 'A friendly programming language', 'developer', Braces),
  entry('nodejs', 'Node.js', 'JavaScript outside the browser', 'developer', Hexagon, 'node'),
  entry('go', 'Go', 'Simple, fast compiled language', 'developer', Code2),
  entry('ruby', 'Ruby', 'A programmer’s best friend', 'developer', Gem, 'irb'),
  entry('lua5.4', 'Lua', 'Small embeddable scripting language', 'developer', Code2, 'lua5.4'),
  entry('build-base', 'Build Essentials', 'GCC, make and headers', 'developer', Hammer, 'gcc'),
  entry('sqlite', 'SQLite', 'A self-contained SQL database', 'developer', Database, 'sqlite3'),
  entry('vim', 'Vim', 'The ubiquitous modal editor', 'editors', PenLine),
  entry('neovim', 'Neovim', 'Vim, refactored and extensible', 'editors', PenLine, 'nvim'),
  entry('nano', 'nano', 'A simple editor for beginners', 'editors', PenLine),
  entry('micro', 'micro', 'A modern terminal editor', 'editors', PenLine),
  entry('helix', 'Helix', 'A post-modern modal editor', 'editors', PenLine, 'hx'),
  entry('htop', 'htop', 'Interactive process viewer', 'system', Activity),
  entry('btop', 'btop', 'Beautiful resource monitor', 'system', Activity),
  entry('fastfetch', 'Fastfetch', 'Show system information in style', 'system', Sparkles),
  entry('lsof', 'lsof', 'List open files', 'system', FileSearch),
  entry('strace', 'strace', 'Trace system calls', 'system', Cpu),
  entry('tmux', 'tmux', 'Terminal multiplexer', 'utilities', LayoutPanelTop),
  entry('jq', 'jq', 'Slice and filter JSON', 'utilities', Braces),
  entry('ripgrep', 'ripgrep', 'Search files recursively, fast', 'utilities', Search, 'rg'),
  entry('fd', 'fd', 'A simple, fast alternative to find', 'utilities', FileSearch),
  entry('bat', 'bat', 'cat with wings: syntax highlighting', 'utilities', BookOpen),
  entry('fzf', 'fzf', 'Command-line fuzzy finder', 'utilities', Search),
  entry('tree', 'tree', 'Show folders as a tree', 'utilities', LayoutPanelTop),
  entry('ncdu', 'ncdu', 'See what uses disk space', 'utilities', Archive),
  entry('mc', 'Midnight Commander', 'Two-pane file manager', 'utilities', LayoutPanelTop),
  entry('p7zip', '7-Zip', 'Pack and unpack archives', 'utilities', Archive, '7z'),
  entry('curl', 'curl', 'Transfer data with URLs', 'internet', Download),
  entry('wget', 'GNU Wget', 'Download files from the web', 'internet', Download),
  entry('lynx', 'Lynx', 'Text-mode web browser', 'internet', Globe),
  entry('w3m', 'w3m', 'Text web browser with tables', 'internet', Globe),
  entry('openssh-client', 'OpenSSH', 'Secure shell client', 'internet', KeyRound, 'ssh'),
  entry('irssi', 'Irssi', 'IRC chat client', 'internet', MessagesSquare),
  entry('aria2', 'aria2', 'Multi-protocol download utility', 'internet', Download, 'aria2c'),
  entry('nmap', 'Nmap', 'Network exploration and scanning', 'internet', Radar),
  entry('rsync', 'rsync', 'Fast file synchronisation', 'internet', Network),
  entry('nethack', 'NetHack', 'The classic dungeon adventure', 'games', Gamepad2),
  entry('cmatrix', 'CMatrix', 'Falling green characters', 'games', SquareTerminal),
  entry('figlet', 'FIGlet', 'Big letters from ordinary text', 'games', Sparkles, 'figlet Nimbus'),
  entry('fortune', 'fortune', 'A random saying', 'games', Sparkles),
  entry('sl', 'sl', 'A steam locomotive for typos', 'games', SquareTerminal),
  entry('ffmpeg', 'FFmpeg', 'Convert and process audio and video', 'multimedia', Clapperboard),
  entry('imagemagick', 'ImageMagick', 'Edit and convert images', 'multimedia', ImageIcon, 'magick'),
  entry('sox', 'SoX', 'The Swiss Army knife of audio', 'multimedia', Music),
  entry('mpg123', 'mpg123', 'Fast MP3 player', 'multimedia', Music),
  entry('bc', 'bc', 'Arbitrary precision calculator', 'science', Calculator),
  entry('gnuplot', 'gnuplot', 'Plot functions and data', 'science', LineChart),
  entry('octave', 'GNU Octave', 'Numerical computing language', 'science', FlaskConical),
  entry('maxima', 'Maxima', 'Computer algebra system', 'science', Calculator),
];

const byName = new Map(CATALOG.map((item) => [item.name, item]));

export function catalogEntry(name: string): CatalogEntry | undefined {
  return byName.get(name);
}

export function categoryById(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
