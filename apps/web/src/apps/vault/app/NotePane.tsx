import { BookOpen, PencilLine, Trash2 } from 'lucide-react';
import { useRef } from 'react';

import { openInCode } from '@/system/open';

import { NoteEditor } from '../features/editor/NoteEditor';
import { Breadcrumb } from '../features/note/Breadcrumb';
import { InlineTitle } from '../features/note/InlineTitle';
import { NoteReader } from '../features/reader/NoteReader';
import type { Tab, TabMode } from '../features/tabs/tabs';
import { useDocument } from '../shared/data/useDocument';
import type { Resolver } from '../shared/resolve';
import type { VaultNavigator } from '../shared/types';
import { PendingButton, ProgressBar, Skeleton } from '../shared/ui';

import { recallScroll, rememberScroll } from './scrollMemory';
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
  onRename: (name: string) => Promise<void>;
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
}: NotePaneProps) {
  const { store, index, io, root } = engine;
  const { rel, mode } = tab;
  const doc = useDocument(store, rel);
  const place = `${root}:${tab.id}:${rel}`;
  const onScrollRatio = (ratio: number) => rememberScroll(place, ratio);
  const ready = doc.status === 'ready';
  const body = useRef<HTMLDivElement>(null);

  return (
    <div className={styles.note}>
      <header className={styles.noteBar}>
        <Breadcrumb rel={rel} onRevealFolder={onRevealFolder} />
        <SaveStatus saving={doc.saving} dirty={doc.dirty} failed={doc.saveError !== null} />
        <div className={styles.segment} role="group" aria-label="Reading or editing">
          <button
            type="button"
            aria-pressed={mode === 'read'}
            className={mode === 'read' ? styles.on : undefined}
            disabled={!ready}
            onClick={() => onModeChange('read')}
          >
            <BookOpen size={13} /> Read
          </button>
          <button
            type="button"
            aria-pressed={mode === 'edit'}
            className={mode === 'edit' ? styles.on : undefined}
            disabled={!ready}
            onClick={() => onModeChange('edit')}
          >
            <PencilLine size={13} /> Edit
          </button>
        </div>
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
        {ready && <InlineTitle key={rel} rel={rel} host={body} view={mode} onRename={onRename} />}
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
            target={tab.target}
            startRatio={recallScroll(place)}
            onScrollRatio={onScrollRatio}
          />
        )}
        {ready && mode === 'edit' && (
          <NoteEditor
            key={`${tab.id}:${rel}`}
            text={doc.text}
            onChange={(text) => store.edit(rel, text)}
            notes={notes}
            target={tab.target}
            startRatio={recallScroll(place)}
            onScrollRatio={onScrollRatio}
          />
        )}
      </div>
    </div>
  );
}

function SaveStatus({
  saving,
  dirty,
  failed,
}: {
  saving: boolean;
  dirty: boolean;
  failed: boolean;
}) {
  let text = '';
  if (saving) text = 'Saving';
  else if (failed) text = 'Not saved';
  else if (dirty) text = 'Unsaved';
  return (
    <span className={styles.saveStatus} role="status">
      {text}
      {saving && <span className={styles.dots} aria-hidden="true" />}
    </span>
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
