/** App Center's Developer Tools category. */
import {
  Binary,
  Blocks,
  BookMarked,
  Braces,
  Code2,
  Cog,
  Database,
  Fish,
  Gem,
  GitBranch,
  GitCompare,
  Hammer,
  Hexagon,
  LayoutTemplate,
  LibraryBig,
  Package,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('developer');

export const DEVELOPER: CatalogEntry[] = [
  app('git', 'Git', 'Distributed version control', GitBranch),
  app('python3', 'Python', 'A friendly programming language', Braces),
  app('nodejs', 'Node.js', 'JavaScript outside the browser', Hexagon, 'node'),
  app('go', 'Go', 'Simple, fast compiled language', Code2),
  app('ruby', 'Ruby', 'A programmer’s best friend', Gem, 'irb'),
  app('lua5.4', 'Lua', 'Small embeddable scripting language', Code2, 'lua5.4'),
  app('build-base', 'Build Essentials', 'GCC, make and headers', Hammer, 'gcc'),
  app('sqlite', 'SQLite', 'A self-contained SQL database', Database, 'sqlite3'),
  app('geany', 'Geany', 'A fast, lightweight IDE', Code2),
  app('codeblocks', 'Code::Blocks', 'An IDE for C, C++ and Fortran', Blocks),
  app('thonny', 'Thonny', 'Python IDE for beginners', Braces),
  app('bluefish', 'Bluefish', 'An editor for web developers', Fish),
  app('meld', 'Meld', 'Compare and merge files and folders', GitCompare),
  app('kdiff3', 'KDiff3', 'Diff and merge up to three files', GitCompare),
  app('gitg', 'gitg', 'Browse the history of Git repositories', GitBranch),
  app('git-gui', 'Git GUI', 'Stage and commit with a window', GitBranch, 'git gui'),
  app('tig', 'tig', 'Browse Git history in the terminal', GitBranch),
  app('lazygit', 'lazygit', 'A simple terminal UI for Git', GitBranch),
  app('github-cli', 'GitHub CLI', 'GitHub from the command line', GitBranch, 'gh'),
  app('sqlitebrowser', 'DB Browser for SQLite', 'Create and edit SQLite databases', Database),
  app('ghex', 'GHex', 'Edit files byte by byte', Binary),
  app('okteta', 'Okteta', 'Hex editor with structure views', Binary),
  app('glade', 'Glade', 'Design GTK user interfaces', LayoutTemplate),
  app('devhelp', 'Devhelp', 'Browse API documentation', BookMarked),
  app('zeal', 'Zeal', 'Offline documentation browser', LibraryBig),
  app('rust', 'Rust', 'Fast, reliable systems programming', Cog, 'rustc --version'),
  app('cargo', 'Cargo', 'Rust’s package manager and build tool', Package),
  app('php83', 'PHP', 'A popular language for the web', Code2, 'php83 -a'),
];
