import {
  ArrowLeft,
  FilePen,
  FilePlus2,
  FileOutput,
  FileText,
  FolderOpen,
  House,
  Info,
  Pin,
  PinOff,
  Printer,
  Save,
  X,
} from 'lucide-react';
import type { Node as PMNode } from 'prosemirror-model';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { keyTip } from '@/components/office/ribbonControls';
import { fs } from '@/system/fs';
import { basename, dirname, displayPath } from '@/system/fs/paths';

import { BusyIcon } from '../../shared/editor/Spinner';
import { useWriter, type BackstagePage } from '../../shared/editor/store';
import { TEMPLATES } from '../../shared/model/templates';

import styles from './Backstage.module.css';
import { useFileContext } from './context';
import { InfoPage } from './InfoPage';
import { closeDocument, newDocument, openFile, openPath } from './open';
import { TemplateThumbnail } from './TemplateThumbnail';
import { sortedRecent, useRecentFiles } from './recent';
import { saveFile, saveFileAs } from './save';

/**
 * The File tab's backstage: Word's full-window pages for what's done
 * with the document as a whole. Home, New, Open and Info are pages;
 * Save, Save As and Close act at once, and leave it when they're done.
 */

interface Props {
  /** How many words the document has, as Review › Word Count counts them. */
  words: (doc: PMNode) => number;
  /** The Print page. */
  print: ReactNode;
  /** The Export page. */
  exportPage: ReactNode;
}

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const when = (time: number) =>
  new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** File › New's choices: a blank document, then the templates, each drawn in miniature. */
function NewDocuments({ onDone }: { onDone: () => void }) {
  const create = (template?: string) => {
    newDocument(template);
    onDone();
  };
  return (
    <div className={styles.templates}>
      <button type="button" className={styles.template} onClick={() => create()}>
        <span className={styles.thumbnail} aria-hidden="true" />
        <span>Blank document</span>
      </button>
      {TEMPLATES.map((template) => (
        <button
          key={template.id}
          type="button"
          className={styles.template}
          onClick={() => create(template.id)}
        >
          <TemplateThumbnail template={template} />
          <span>{template.name}</span>
        </button>
      ))}
    </div>
  );
}

function RecentList({ onDone, empty }: { onDone: () => void; empty: string }) {
  const ctx = useFileContext();
  const files = useRecentFiles((state) => state.files);
  const { remove, togglePin } = useRecentFiles.getState();
  const home = fs.home();
  if (!files.length) return <p className={styles.empty}>{empty}</p>;
  return (
    <ul className={styles.recent} aria-label="Recent documents">
      {sortedRecent(files).map((file) => (
        <li key={file.path} className={styles.recentRow}>
          <button
            type="button"
            className={styles.recentOpen}
            title={displayPath(file.path, home)}
            onClick={() => {
              onDone();
              void openPath(ctx, file.path);
            }}
          >
            <FileText size={22} className={styles.fileIcon} aria-hidden="true" />
            <span className={styles.recentName}>{basename(file.path)}</span>
            <span className={styles.recentFolder}>{displayPath(dirname(file.path), home)}</span>
            <span className={styles.recentWhen}>{when(file.used)}</span>
          </button>
          <button
            type="button"
            className={styles.rowAction}
            data-on={file.pinned || undefined}
            aria-label={file.pinned ? 'Unpin from list' : 'Pin to list'}
            title={file.pinned ? 'Unpin from list' : 'Pin to list'}
            onClick={() => togglePin(file.path)}
          >
            {file.pinned ? <PinOff size={14} /> : <Pin size={14} />}
          </button>
          <button
            type="button"
            className={styles.rowAction}
            aria-label="Remove from list"
            title="Remove from list"
            onClick={() => remove(file.path)}
          >
            <X size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function RailButton({
  icon,
  label,
  current,
  busy = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  current?: boolean;
  /** Whether what it started is still going on. */
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.railButton}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
    >
      <BusyIcon busy={busy} size={16}>
        {icon}
      </BusyIcon>
      <span>{label}</span>
    </button>
  );
}

export function Backstage({ words, print, exportPage }: Props) {
  const ctx = useFileContext();
  const set = useWriter((state) => state.set);
  const page = useWriter((state) => state.backstage ?? 'home');
  const setPage = (backstage: BackstagePage) => set({ backstage });
  const back = useRef<HTMLButtonElement>(null);
  const leave = () => set({ backstage: null });

  useEffect(() => back.current?.focus(), []);

  // Which of Save and Save As was clicked, for the spinner while the file is written.
  const [clicked, setClicked] = useState<string | null>(null);
  const writing = useWriter((state) => state.busy !== null);
  const acting = writing ? clicked : null;

  const act = (name: string, command: () => Promise<boolean>) => {
    setClicked(name);
    void command().then((done) => {
      if (done) leave();
    });
  };

  const pages: Record<BackstagePage, ReactNode> = {
    home: (
      <>
        <h1 className={styles.heading}>{greeting()}</h1>
        <h2 className={styles.subheading}>New</h2>
        <NewDocuments onDone={leave} />
        <h2 className={styles.subheading}>Recent</h2>
        <RecentList onDone={leave} empty="Documents you open or save will show here." />
      </>
    ),
    new: (
      <>
        <h1 className={styles.heading}>New</h1>
        <NewDocuments onDone={leave} />
      </>
    ),
    open: (
      <>
        <h1 className={styles.heading}>Open</h1>
        <div className={styles.openSplit}>
          <div className={styles.places}>
            <button type="button" className={styles.place} aria-current="true">
              <FileText size={20} aria-hidden="true" />
              <span>Recent</span>
            </button>
            <button
              type="button"
              className={styles.place}
              onClick={() => {
                void openFile(ctx);
                leave();
              }}
            >
              <FolderOpen size={20} aria-hidden="true" />
              <span>Browse</span>
            </button>
          </div>
          <div className={styles.openList}>
            <RecentList onDone={leave} empty="You haven’t opened any documents yet." />
          </div>
        </div>
      </>
    ),
    info: <InfoPage words={words} />,
    print,
    export: exportPage,
  };

  return (
    <div
      className={styles.backstage}
      role="dialog"
      aria-label="File"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        leave();
      }}
    >
      <nav className={styles.rail} aria-label="File">
        <button
          ref={back}
          type="button"
          className={styles.back}
          aria-label="Back"
          title="Back"
          onClick={leave}
        >
          <ArrowLeft size={18} />
        </button>
        <RailButton
          icon={<House size={16} />}
          label="Home"
          current={page === 'home'}
          onClick={() => setPage('home')}
        />
        <RailButton
          icon={<FilePlus2 size={16} />}
          label="New"
          current={page === 'new'}
          onClick={() => setPage('new')}
        />
        <RailButton
          icon={<FolderOpen size={16} />}
          label="Open"
          current={page === 'open'}
          onClick={() => setPage('open')}
        />
        <hr className={styles.railRule} />
        <RailButton
          icon={<Info size={16} />}
          label="Info"
          current={page === 'info'}
          onClick={() => setPage('info')}
        />
        <RailButton
          icon={<Save size={16} />}
          label="Save"
          busy={acting === 'save'}
          onClick={() => act('save', () => saveFile(ctx))}
        />
        <RailButton
          icon={<FilePen size={16} />}
          label="Save As"
          busy={acting === 'saveAs'}
          onClick={() => act('saveAs', () => saveFileAs(ctx))}
        />
        <RailButton
          icon={<Printer size={16} />}
          label="Print"
          current={page === 'print'}
          onClick={() => setPage('print')}
        />
        <RailButton
          icon={<FileOutput size={16} />}
          label="Export"
          current={page === 'export'}
          onClick={() => setPage('export')}
        />
        <hr className={styles.railRule} />
        <RailButton icon={<X size={16} />} label="Close" onClick={() => closeDocument(ctx)} />
      </nav>
      <main className={styles.page}>{pages[page]}</main>
    </div>
  );
}

/** The File tab, first in the ribbon's row of tabs, which opens the backstage. */
export function FileTab() {
  const set = useWriter((state) => state.set);
  return (
    <button
      type="button"
      className={styles.fileTab}
      {...keyTip('F')}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => set({ backstage: 'home' })}
    >
      File
    </button>
  );
}
