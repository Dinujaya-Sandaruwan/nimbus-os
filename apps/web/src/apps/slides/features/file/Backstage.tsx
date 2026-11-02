import {
  ArrowLeft,
  FileOutput,
  FilePen,
  FilePlus2,
  FolderOpen,
  House,
  Info,
  Printer,
  Save,
  X,
} from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

import { keyTip } from '@/components/office/ribbonControls';

import { useSlides, type BackstagePage } from '../../shared/store/store';

import styles from './Backstage.module.css';
import { NewTiles, RailButton, RecentList } from './BackstageParts';
import { useFileContext } from './context';
import { InfoPage } from './InfoPage';
import { closeDeck, openFile } from './open';
import { saveFile } from './save';
import { SaveAsPage } from './SaveAsPage';
import { Spinner } from '../../shared/ui/Spinner';
import { usePending } from '../../shared/ui/usePending';

/**
 * The File tab's backstage: PowerPoint's full-window pages for what's done
 * with the presentation as a whole. A new window starts here, on New.
 */

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export interface BackstageSlots {
  print?: ReactNode;
  exportPage?: ReactNode;
}

function OpenPage({ onDone }: { onDone: () => void }) {
  const ctx = useFileContext();
  const browsing = usePending();
  return (
    <>
      <h1 className={styles.heading}>Open</h1>
      <div className={styles.openSplit}>
        <div className={styles.places}>
          <button type="button" className={styles.place} aria-current="true">
            <House size={20} aria-hidden="true" />
            <span>Recent</span>
          </button>
          <button
            type="button"
            className={styles.place}
            aria-busy={browsing.busy || undefined}
            onClick={() =>
              browsing.run(async () => {
                if (await openFile(ctx)) onDone();
              })
            }
          >
            {browsing.spinning ? (
              <Spinner size={20} label="Opening" />
            ) : (
              <FolderOpen size={20} aria-hidden="true" />
            )}
            <span>Browse</span>
          </button>
        </div>
        <div className={styles.openList}>
          <RecentList onDone={onDone} empty="You haven’t opened any presentations yet." />
        </div>
      </div>
    </>
  );
}

export function Backstage({ print, exportPage }: BackstageSlots) {
  const ctx = useFileContext();
  const set = useSlides((state) => state.set);
  const page = useSlides((state) => state.backstage ?? 'home');
  const setPage = (backstage: BackstagePage) => set({ backstage });
  const back = useRef<HTMLButtonElement>(null);
  const saving = usePending();
  const leave = () => set({ backstage: null });

  useEffect(() => back.current?.focus(), []);

  const pages: Record<BackstagePage, ReactNode> = {
    home: (
      <>
        <h1 className={styles.heading}>{greeting()}</h1>
        <h2 className={styles.subheading}>New</h2>
        <NewTiles onDone={leave} count={4} />
        <h2 className={styles.subheading}>Recent</h2>
        <RecentList onDone={leave} empty="Presentations you open or save will show here." />
      </>
    ),
    new: (
      <>
        <h1 className={styles.heading}>New</h1>
        <NewTiles onDone={leave} />
      </>
    ),
    open: <OpenPage onDone={leave} />,
    info: <InfoPage />,
    saveAs: <SaveAsPage onDone={leave} />,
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
          busy={saving}
          onClick={() =>
            saving.run(async () => {
              if (await saveFile(ctx)) leave();
            })
          }
        />
        <RailButton
          icon={<FilePen size={16} />}
          label="Save As"
          current={page === 'saveAs'}
          onClick={() => setPage('saveAs')}
        />
        {print !== undefined && (
          <RailButton
            icon={<Printer size={16} />}
            label="Print"
            current={page === 'print'}
            onClick={() => setPage('print')}
          />
        )}
        {exportPage !== undefined && (
          <RailButton
            icon={<FileOutput size={16} />}
            label="Export"
            current={page === 'export'}
            onClick={() => setPage('export')}
          />
        )}
        <hr className={styles.railRule} />
        <RailButton icon={<X size={16} />} label="Close" onClick={() => closeDeck(ctx)} />
      </nav>
      <main className={styles.page}>{pages[page] ?? pages.home}</main>
    </div>
  );
}

/** The ribbon's File tab, which opens the backstage on Home. */
export function FileTab() {
  const set = useSlides((state) => state.set);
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
