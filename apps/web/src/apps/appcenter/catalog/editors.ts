/** App Center's Editors category. */
import { Braces, Feather, FileCode, FileText, NotebookPen, PenLine } from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('editors');

export const EDITORS: CatalogEntry[] = [
  app('vim', 'Vim', 'The ubiquitous modal editor', PenLine),
  app('neovim', 'Neovim', 'Vim, refactored and extensible', PenLine, 'nvim'),
  app('nano', 'nano', 'A simple editor for beginners', PenLine),
  app('micro', 'micro', 'A modern terminal editor', PenLine),
  app('helix', 'Helix', 'A post-modern modal editor', PenLine, 'hx'),
  app('gnome-text-editor', 'Text Editor', 'GNOME’s simple text editor', NotebookPen),
  app('gedit', 'gedit', 'An easy, general-purpose text editor', NotebookPen),
  app('mousepad', 'Mousepad', 'A simple text editor for Xfce', NotebookPen),
  app('pluma', 'Pluma', 'A small text editor for MATE', Feather),
  app('kate', 'Kate', 'An advanced editor for many documents', FileCode),
  app('kwrite', 'KWrite', 'A light text editor from KDE', FileText),
  app('gvim', 'GVim', 'Vim in a window of its own', PenLine),
  app('emacs-x11', 'GNU Emacs', 'The extensible, self-documenting editor', Braces, 'emacs'),
  app('kakoune', 'Kakoune', 'Modal editing, selection first', PenLine, 'kak'),
  app('vis', 'vis', 'Vim-like editor with structural regexes', PenLine),
  app('joe', 'JOE', 'Joe’s Own Editor', PenLine),
  app('mg', 'mg', 'A tiny Emacs-like editor', PenLine),
];
