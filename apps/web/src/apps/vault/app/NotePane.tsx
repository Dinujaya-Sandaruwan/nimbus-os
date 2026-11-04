import { BookOpen, ChevronLeft, ChevronRight, PencilLine, Trash2 } from 'lucide-react';
import { useMemo, useRef, type RefObject } from 'react';

import { openInCode } from '@/system/open';

import { LazyNoteEditor } from '../features/editor/LazyNoteEditor';
import type { EditorAction } from '../features/editor/extensions';
import type { NoteEditorHandle } from '../features/editor/NoteEditor';
import { preloadNoteEditor } from '../features/editor/preload';
import { Breadcrumb } from '../features/note/Breadcrumb';
import { InlineTitle } from '../features/note/InlineTitle';
import { StatusBar, type SaveState } from '../features/note/StatusBar';
import { makeDrawer } from '../features/reader/drawer';
import { NoteReader } from '../features/reader/NoteReader';
import type { Tab, TabMode } from '../features/tabs/tabs';
import { useDocument } from '../shared/data/useDocument';
import type { Resolver } from '../shared/resolve';
import type { VaultNavigator } from '../shared/types';
import { PendingButton, ProgressBar, Skeleton } from '../shared/ui';

import { arriveAt, leaveView } from './scrollMemory';
import type { Engine } from './useEngine';
import styles from './Workspace.module.css';

interface NotePaneProps {
  tab: Tab;
  engine: Engine;
  nav: VaultNavigator;
  resolver: Resolver;
  listed: boolean;
  notes: readonly string[];
  onModeChange: (mode: TabMode) => void;
  onCloseTab: () => void;
  onRevealFolder: (folder: string) => void;
  /** Says what's wrong with the name, if it's one that can't be had. */
  onRename: (name: string) => Promise<string | null>;
  /** This note's just been made and its name is ready to be typed over. */
  naming: boolean;
  onNamed: () => string;
  onTypedBody: (text: string) => void;
  backlinks: number;
  onShowBacklinks: () => void;
  onBack: () => void;
  onForward: () => void;
  editor: RefObject<NoteEditorHandle | null>;
  takeEditorAction: () => EditorAction | null;
  takeTyped: () => string;
  sourceMode: boolean;
  onSourceMode: (source: boolean) => void;
  onTopLine: (line: number) => void;
}

/** One note: its path, how it's saving, whatever's wrong, and the note itself. */
export function NotePane({
  tab,
  engine,
  nav,
  resolver,
  listed,
  notes,
  onModeChange,
  onCloseTab,
  onRevealFolder,
  onRename,
  naming,
  onNamed,
  onTypedBody,
  backlinks,
  onShowBacklinks,
  onBack,
  onForward,
  editor,
  takeEditorAction,
  takeTyped,
  sourceMode,
  onSourceMode,
  onTopLine,
}: NotePaneProps) {
  const { store, index, io, root } = engine;
  const { rel, mode } = tab;
  const doc = useDocument(store, rel);
  const place = `${root}:${tab.id}:${rel}`;
  const ready = doc.status === 'ready';
  const length = ready ? doc.text.length : 0;
  const arrival = (width: number) => arriveAt(place, mode, length, width);
  const body = useRef<HTMLDivElement>(null);
  const draw = useMemo(
    () =>
      makeDrawer({
        rel,
        root,
        io,
        index,
        nav,
        resolveFrom: (from) => (linked) => resolver.resolve(linked, from),
      }),
    [rel, root, io, index, nav, resolver],
  );
  let save: SaveState = 'saved';
  if (doc.saving) save = 'saving';
  else if (doc.saveError !== null) save = 'failed';
  else if (doc.dirty) save = 'unsaved';

  return (
    <div className={styles.note}>
      <header className={styles.noteBar}>
        <button
          type="button"
          className={styles.noteBarButton}
          aria-label="Back"
          title="Back (⌘[)"
          disabled={!tab.back.length}
          onClick={onBack}
        >
          <ChevronLeft size={15} />
        </button>
        <button
          type="button"
          className={styles.noteBarButton}
          aria-label="Forward"
          title="Forward (⌘])"
          disabled={!tab.forward.length}
          onClick={onForward}
        >
          <ChevronRight size={15} />
        </button>
        <Breadcrumb rel={rel} onRevealFolder={onRevealFolder} />
        <button
          type="button"
          className={styles.noteBarButton}
          aria-label={mode === 'read' ? 'Edit' : 'Read'}
          title={mode === 'read' ? 'Edit (⌘E)' : 'Read (⌘E)'}
          disabled={!ready}
          onPointerEnter={() => void preloadNoteEditor()}
          onClick={() => onModeChange(mode === 'read' ? 'edit' : 'read')}
        >
          {mode === 'read' ? <PencilLine size={14} /> : <BookOpen size={14} />}
        </button>
      </header>

      {doc.saveError !== null && !doc.conflict && (
        <div className={styles.banner} role="alert">
          <span>Couldn’t save: {doc.saveError}. Your text is still here.</span>
          <PendingButton onClick={() => store.save(rel)}>Try again</PendingButton>
        </div>
      )}
      {doc.conflict?.kind === 'changed' && (
        <div className={styles.banner} role="alert">
          <span>This note changed on disk while you were editing it.</span>
          <PendingButton onClick={() => store.resolveConflict(rel, 'mine')}>
            Keep mine
          </PendingButton>
          {doc.conflict.diskText !== null && (
            <PendingButton onClick={() => store.resolveConflict(rel, 'disk')}>
              Use the version on disk
            </PendingButton>
          )}
        </div>
      )}
      {doc.conflict?.kind === 'deleted' && (
        <div className={styles.banner} role="alert">
          <span>This note has gone from the disk. What’s here hasn’t been lost.</span>
          <PendingButton onClick={() => store.resolveConflict(rel, 'mine')}>
            Save it again
          </PendingButton>
          <PendingButton icon={<Trash2 size={13} />} onClick={onCloseTab}>
            Let it go
          </PendingButton>
        </div>
      )}

      <div ref={body} className={styles.noteBody}>
        {ready && (
          <InlineTitle
            key={rel}
            rel={rel}
            host={body}
            view={mode}
            onRename={onRename}
            naming={naming}
            onNamed={onNamed}
            onTypedBody={onTypedBody}
          />
        )}
        {doc.status === 'loading' && (
          <div className={styles.noteLoading} role="status" aria-label="Opening the note">
            <ProgressBar />
            <Skeleton />
          </div>
        )}
        {doc.status === 'failed' && (
          <Problem
            title="This note couldn’t be read"
            detail={doc.loadError ?? undefined}
            action={
              <PendingButton primary onClick={() => store.retryLoad(rel)}>
                Try again
              </PendingButton>
            }
          />
        )}
        {doc.status === 'undecodable' && (
          <Problem
            title="This file isn’t text that can be shown"
            detail="It hasn’t been changed. You can look at it in Code."
            action={
              <PendingButton onClick={() => openInCode(`${root}/${rel}`)}>
                Open in Code
              </PendingButton>
            }
          />
        )}
        {doc.status === 'toolarge' && (
          <Problem
            title="This note is too large to open here"
            detail="Notes over 5 MB open in Code instead."
            action={
              <PendingButton onClick={() => openInCode(`${root}/${rel}`)}>
                Open in Code
              </PendingButton>
            }
          />
        )}
        {ready && mode === 'read' && (
          <NoteReader
            key={`${tab.id}:${rel}`}
            rel={rel}
            text={doc.text}
            root={root}
            io={io}
            index={index}
            nav={nav}
            resolver={resolver}
            listed={listed}
            onToggleTask={(line) => void store.toggleTask(rel, line)}
            onChangeProperty={(at, value) => void store.setProperty(rel, at, value)}
            onStartWriting={() => onModeChange('edit')}
            target={tab.target}
            arrival={arrival}
            onLeave={(view, moved) => leaveView(place, 'read', length, view, moved)}
            onTopLine={onTopLine}
          />
        )}
        {ready && mode === 'edit' && (
          <LazyNoteEditor
            // Not by name: a rename mustn't cost the caret, the undo history or keys on their way.
            key={`${tab.id}:${store.idOf(rel) ?? rel}`}
            text={doc.text}
            onChange={(text) => store.edit(rel, text)}
            notes={notes}
            target={tab.target}
            arrival={arrival}
            onLeave={(view, moved) => leaveView(place, 'edit', length, view, moved)}
            sessionKey={place}
            rel={rel}
            root={root}
            io={io}
            index={index}
            nav={nav}
            resolve={(linked) => resolver.resolve(linked, rel)}
            listed={listed}
            draw={draw}
            handle={editor}
            takeAction={takeEditorAction}
            takeTyped={takeTyped}
            onSourceMode={onSourceMode}
            onTopLine={onTopLine}
          />
        )}
      </div>
      <StatusBar
        text={ready ? doc.text : null}
        backlinks={backlinks}
        save={save}
        onShowBacklinks={onShowBacklinks}
        source={ready && mode === 'edit' ? sourceMode : null}
        onToggleSource={() => editor.current?.run('source')}
      />
    </div>
  );
}

function Problem({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action: React.ReactNode;
}) {
  return (
    <div className={styles.problem} role="alert">
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
      {action}
    </div>
  );
}
