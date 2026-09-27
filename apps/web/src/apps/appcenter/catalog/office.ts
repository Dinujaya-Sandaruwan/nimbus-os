/** App Center's Productivity category. */
import {
  AlarmClock,
  Book,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Contact,
  Database,
  FileText,
  NotebookTabs,
  Presentation,
  Shapes,
  Sheet,
  Sigma,
  StickyNote,
  Table,
  Users,
  Wallet,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('office');

export const OFFICE: CatalogEntry[] = [
  app('libreoffice', 'LibreOffice', 'The complete office suite', Briefcase),
  app('libreoffice-writer', 'LibreOffice Writer', 'Write letters, reports and books', FileText),
  app('libreoffice-calc', 'LibreOffice Calc', 'Spreadsheets and charts', Sheet),
  app('libreoffice-impress', 'LibreOffice Impress', 'Make slide presentations', Presentation),
  app('libreoffice-draw', 'LibreOffice Draw', 'Diagrams, flowcharts and posters', Shapes),
  app('libreoffice-math', 'LibreOffice Math', 'Typeset mathematical formulas', Sigma),
  app('libreoffice-base', 'LibreOffice Base', 'Desktop databases and forms', Database),
  app('abiword', 'AbiWord', 'A lightweight word processor', FileText),
  app('gnumeric', 'Gnumeric', 'Fast and accurate spreadsheets', Table),
  app('evince', 'Document Viewer', 'Read PDFs and other documents', FileText),
  app('okular', 'Okular', 'View and annotate any document', BookOpen),
  app('atril', 'Atril', 'A simple document viewer', BookOpen),
  app('mupdf-x11', 'MuPDF', 'A small, fast PDF viewer', FileText, 'mupdf'),
  app('foliate', 'Foliate', 'Read e-books in comfort', Book),
  app('zim', 'Zim', 'A desktop wiki for your notes', NotebookTabs),
  app('gnote', 'Gnote', 'Simple notes that link together', StickyNote),
  app('xpad', 'Xpad', 'Sticky notes for your desktop', StickyNote),
  app('gnome-calendar', 'Calendar', 'Keep track of your events', Calendar),
  app('gnome-contacts', 'Contacts', 'Your address book', Contact),
  app('korganizer', 'KOrganizer', 'Calendar, to-dos and journal', CalendarCheck),
  app('kontact', 'Kontact', 'Mail, calendar and contacts together', Users),
  app('osmo', 'Osmo', 'A handy personal organiser', CalendarDays),
  app('kalarm', 'KAlarm', 'Reminders and alarm messages', AlarmClock),
  app('gnucash', 'GnuCash', 'Accounting for home and small business', Wallet),
];
