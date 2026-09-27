/** App Center's Internet category. */
import {
  AtSign,
  Compass,
  Download,
  Feather,
  Globe,
  Keyboard,
  KeyRound,
  Mail,
  MessagesSquare,
  Moon,
  Network,
  Radar,
  Sailboat,
  Send,
  Shield,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('internet');

export const INTERNET: CatalogEntry[] = [
  app('curl', 'curl', 'Transfer data with URLs', Download),
  app('wget', 'GNU Wget', 'Download files from the web', Download),
  app('lynx', 'Lynx', 'Text-mode web browser', Globe),
  app('w3m', 'w3m', 'Text web browser with tables', Globe),
  app('openssh-client', 'OpenSSH', 'Secure shell client', KeyRound, 'ssh'),
  app('irssi', 'Irssi', 'IRC chat client', MessagesSquare),
  app('aria2', 'aria2', 'Multi-protocol download utility', Download, 'aria2c'),
  app('nmap', 'Nmap', 'Network exploration and scanning', Radar),
  app('rsync', 'rsync', 'Fast file synchronisation', Network),
  app('firefox', 'Firefox', 'Fast, private web browsing', Globe),
  app('firefox-esr', 'Firefox ESR', 'Firefox’s extended support release', Globe),
  app('epiphany', 'GNOME Web', 'A simple, clean web browser', Compass),
  app('falkon', 'Falkon', 'A fast Qt web browser', Globe),
  app('konqueror', 'Konqueror', 'KDE’s web browser and file viewer', Globe),
  app('qutebrowser', 'qutebrowser', 'A keyboard-driven web browser', Keyboard),
  app('netsurf', 'NetSurf', 'A small browser with its own engine', Sailboat),
  app('dillo', 'Dillo', 'A tiny, very fast web browser', Feather),
  app('links', 'Links', 'Text browser with a graphics mode', Globe),
  app('luakit', 'luakit', 'A browser you configure in Lua', Moon),
  app('badwolf', 'Badwolf', 'A minimalist, privacy-minded browser', Shield),
  app('vimb', 'vimb', 'A browser with Vim key bindings', Keyboard),
  app('thunderbird', 'Thunderbird', 'Email, calendars and chat', Mail),
  app('evolution', 'Evolution', 'Mail, calendar and contacts', Mail),
  app('geary', 'Geary', 'Modern email for GNOME', Mail),
  app('claws-mail', 'Claws Mail', 'A lightweight, fast email client', Mail),
  app('sylpheed', 'Sylpheed', 'Simple and fast email', Send),
  app('neomutt', 'NeoMutt', 'Email in the terminal', AtSign),
  app('hexchat', 'HexChat', 'A graphical IRC client', MessagesSquare),
  app('polari', 'Polari', 'Chat on IRC from GNOME', MessagesSquare),
];
