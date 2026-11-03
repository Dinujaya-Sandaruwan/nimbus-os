/** Highlights and bookmarks of one book, in reading order, with Markdown export. */
import { Bookmark as BookmarkIcon, Check, Clipboard, Download, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { showSaveDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';

import { notesFileName, notesToMarkdown } from '../exportNotes';
import styles from '../panels.module.css';
import { HIGHLIGHT_HEX } from '../themes';
import type { Bookmark, Highlight } from '../types';
import { IconButton, Segmented, Spinner } from '../ui';
import { usePendingAction } from '../usePending';

import { Sidebar } from './panels';

type Tab = 'highlights' | 'bookmarks';

const percent = (progress: number) => `${String(Math.round(progress * 100))}%`;

export function NotesPanel({
  title,
  author,
  highlights,
  bookmarks,
  onOpenHighlight,
  onOpenBookmark,
  onRemoveHighlight,
  onRemoveBookmark,
  onClose,
}: {
  title: string;
  author?: string;
  highlights: Highlight[];
  bookmarks: Bookmark[];
  onOpenHighlight: (highlight: Highlight) => void;
  onOpenBookmark: (bookmark: Bookmark) => void;
  onRemoveHighlight: (id: string) => void;
  onRemoveBookmark: (id: string) => void;
  onClose: () => void;
}) {
  const win = useWindow();
  const [tab, setTab] = useState<Tab>('highlights');
  const [done, setDone] = useState<'saved' | 'copied' | null>(null);
  const exporting = usePendingAction();

  const sortedHighlights = useMemo(
    () => [...highlights].sort((a, b) => a.progress - b.progress),
    [highlights],
  );
  const sortedBookmarks = useMemo(
    () => [...bookmarks].sort((a, b) => a.progress - b.progress),
    [bookmarks],
  );

  const flash = (what: 'saved' | 'copied') => {
    setDone(what);
    setTimeout(() => {
      setDone(null);
    }, 1800);
  };
  const markdown = () => notesToMarkdown({ title, author }, highlights, bookmarks);

  return (
    <Sidebar
      side="right"
      title="Notes"
      onClose={onClose}
      tabs={
        <Segmented
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'highlights', label: `Highlights ${String(highlights.length)}` },
            { value: 'bookmarks', label: `Bookmarks ${String(bookmarks.length)}` },
          ]}
        />
      }
      footer={
        <>
          <button
            type="button"
            aria-busy={exporting.pending}
            disabled={highlights.length + bookmarks.length === 0}
            onClick={() => {
              // The dialog is waiting on the reader, not the other way round, so no spinner yet.
              void showSaveDialog({
                windowId: win.id,
                title: 'Export Notes',
                defaultName: notesFileName(title),
              }).then((path) => {
                if (!path) return;
                exporting.run(async () => {
                  await fs.write(path, markdown());
                  flash('saved');
                });
              });
            }}
          >
            {exporting.showing ? <Spinner size={13} /> : done === 'saved' ? <Check size={13} /> : <Download size={13} />}
            {done === 'saved' ? 'Saved' : 'Export'}
          </button>
          <button
            type="button"
            disabled={highlights.length + bookmarks.length === 0}
            onClick={() => {
              void navigator.clipboard.writeText(markdown()).then(() => {
                flash('copied');
              });
            }}
          >
            {done === 'copied' ? <Check size={13} /> : <Clipboard size={13} />}
            {done === 'copied' ? 'Copied' : 'Copy'}
          </button>
        </>
      }
    >
      <div className={styles.panelScroll}>
        {tab === 'highlights' &&
          (sortedHighlights.length === 0 ? (
            <div className={styles.panelEmpty}>
              Select text on a page and pick a colour to keep it here.
            </div>
          ) : (
            sortedHighlights.map((highlight) => (
              <div className={styles.note} key={highlight.id}>
                <button
                  type="button"
                  className={styles.noteOpen}
                  onClick={() => {
                    onOpenHighlight(highlight);
                  }}
                >
                  <div className={styles.noteMeta}>
                    <span
                      className={styles.noteDot}
                      style={{ background: HIGHLIGHT_HEX[highlight.color] }}
                    />
                    <span>{highlight.label}</span>
                    <span>{percent(highlight.progress)}</span>
                  </div>
                  <div className={styles.noteQuote}>{highlight.text}</div>
                  {highlight.note && <div className={styles.noteText}>{highlight.note}</div>}
                </button>
                <div className={styles.noteDelete}>
                  <IconButton
                    label="Delete highlight"
                    onClick={() => {
                      onRemoveHighlight(highlight.id);
                    }}
                  >
                    <Trash2 size={13} />
                  </IconButton>
                </div>
              </div>
            ))
          ))}
        {tab === 'bookmarks' &&
          (sortedBookmarks.length === 0 ? (
            <div className={styles.panelEmpty}>
              Bookmark a page with the ribbon in the toolbar, or press B.
            </div>
          ) : (
            sortedBookmarks.map((bookmark) => (
              <div className={styles.note} key={bookmark.id}>
                <button
                  type="button"
                  className={styles.noteOpen}
                  onClick={() => {
                    onOpenBookmark(bookmark);
                  }}
                >
                  <div className={styles.noteMeta}>
                    <BookmarkIcon size={11} />
                    <span>{bookmark.label}</span>
                    <span>{percent(bookmark.progress)}</span>
                  </div>
                  {bookmark.excerpt && <div className={styles.noteQuote}>{bookmark.excerpt}</div>}
                </button>
                <div className={styles.noteDelete}>
                  <IconButton
                    label="Delete bookmark"
                    onClick={() => {
                      onRemoveBookmark(bookmark.id);
                    }}
                  >
                    <Trash2 size={13} />
                  </IconButton>
                </div>
              </div>
            ))
          ))}
      </div>
    </Sidebar>
  );
}
