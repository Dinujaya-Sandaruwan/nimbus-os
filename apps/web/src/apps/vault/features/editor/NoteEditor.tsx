import { forceParsing } from '@codemirror/language';
import { Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';

import { useLatest } from '@/hooks/useLatest';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import { PreviewContext } from '../../shared/preview';
import { NOTE_END, READING_LINE } from '../../shared/topLine';
import type { NoteTarget, VaultIo, VaultNavigator } from '../../shared/types';

import { refreshPreview, type EditorEnv, type EnvRef } from './env';
import {
  createNoteState,
  externalEdit,
  isSourceMode,
  rememberSource,
  toggleSource,
} from './extensions';
import styles from './NoteEditor.module.css';
import { keepSession, minimalChange, takeSession } from './sessions';
import { targetLine } from './target';

/** For things outside the editor that write into the note where the caret is. */
export interface NoteEditorHandle {
  rel: string;
  /** Works out the changes from the note and selection as they are; undo takes them back. */
  edit(
    build: (
      text: string,
      selection: { from: number; to: number },
    ) => readonly { from: number; to: number; insert: string }[],
  ): void;
}

export interface NoteEditorProps {
  text: string;
  onChange: (text: string) => void;
  notes: readonly string[];
  /** Where to start, as a share of the note's height. */
  startRatio?: number;
  onScrollRatio?: (ratio: number) => void;
  /** Tells the outline where the reading has got to. */
  onTopLine?: ((line: number) => void) | undefined;
  target?: NoteTarget | null | undefined;
  /** Which tab and note this is, so undo and the caret come back when it does. */
  sessionKey: string;
  rel: string;
  root: string;
  io: Pick<VaultIo, 'read'>;
  index: Pick<VaultIndex, 'subscribe' | 'textOf'>;
  nav: VaultNavigator;
  resolve: (target: string) => string | null;
  listed: boolean;
  handle?: RefObject<NoteEditorHandle | null> | undefined;
}

/** Embeds and link colours needn't follow every note the index reads as it starts. */
const REFRESH_DELAY_MS = 150;

/** How many of our own edits can still be on their way back through the store. */
const MAX_ECHOES = 8;

/** Parse time allowed before the first paint, so a note doesn't show as raw markup first. */
const FIRST_PARSE_MS = 50;

const scrollRoom = (scroller: HTMLElement) => scroller.scrollHeight - scroller.clientHeight;

function readingLine(view: EditorView): number {
  const { scrollTop, scrollHeight, clientHeight } = view.scrollDOM;
  if (scrollHeight > clientHeight && scrollTop + clientHeight >= scrollHeight - 2) return NOTE_END;
  const height = scrollTop + clientHeight * READING_LINE - view.documentPadding.top;
  return view.state.doc.lineAt(view.lineBlockAtHeight(Math.max(0, height)).from).number - 1;
}

function applyOutsideText(view: EditorView, text: string) {
  const change = minimalChange(view.state.doc.toString(), text);
  if (!change) return;
  view.dispatch({
    changes: change,
    // Undo only ever takes back what was typed here.
    annotations: [externalEdit.of(true), Transaction.addToHistory.of(false)],
  });
}

/** The note as Obsidian's Live Preview shows it, markup hidden except where the caret is. */
export function NoteEditor(props: NoteEditorProps) {
  const { text, notes, listed, target, sessionKey, startRatio, handle, rel } = props;
  const previews = useContext(PreviewContext);
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const envRef = useRef<EnvRef | null>(null);
  const echoes = useRef<string[]>([]);
  const lastRatio = useRef(startRatio ?? 0);
  const lastTarget = useRef<NoteTarget | null | undefined>(undefined);
  const latest = useLatest(props);
  const [source, setSource] = useState(false);

  useImperativeHandle(
    handle,
    () => ({
      rel,
      edit(build) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        const changes = view.state.changes(build(view.state.doc.toString(), { from, to }));
        view.dispatch({
          changes,
          selection: { anchor: changes.mapPos(to, 1) },
          scrollIntoView: true,
          userEvent: 'input.paste',
        });
        view.focus();
      },
    }),
    [rel],
  );

  const currentEnv = (): EditorEnv => ({
    rel: props.rel,
    root: props.root,
    io: props.io,
    index: props.index,
    nav: props.nav,
    previews,
    resolve: props.resolve,
    listed,
    notes,
    onChange(changed) {
      echoes.current.push(changed);
      if (echoes.current.length > MAX_ECHOES) echoes.current.shift();
      latest.current.onChange(changed);
    },
    onSourceChange(next) {
      setSource(next);
      rememberSource(next);
    },
  });

  // Each render, because a saved state outlives the props it first read from.
  useLayoutEffect(() => {
    if (envRef.current) envRef.current.current = currentEnv();
  });

  useLayoutEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const session = takeSession(sessionKey);
    const env: EnvRef = session?.env ?? { current: null };
    env.current = currentEnv();
    envRef.current = env;

    const start = startRatio ?? 0;
    const sameScroll = session?.ratio === start;
    const view = new EditorView({
      state: session?.state ?? createNoteState(text, env),
      parent,
      // Back to the exact pixel, unless the reader has moved the note on in between.
      scrollTo: sameScroll ? session.snapshot : undefined,
    });
    viewRef.current = view;
    lastTarget.current = session?.target;
    lastRatio.current = start;
    setSource(isSourceMode(view.state));
    applyOutsideText(view, text);
    forceParsing(view, view.state.doc.length, FIRST_PARSE_MS);

    const scroller = view.scrollDOM;
    let frame = 0;
    if (!sameScroll && start > 0) {
      const applyRatio = () => {
        scroller.scrollTop = start * scrollRoom(scroller);
      };
      applyRatio();
      // Heights below the fold are guesses until CM's first measure, which runs first.
      frame = requestAnimationFrame(applyRatio);
    }
    const onScroll = () => {
      const ratio = scroller.scrollTop / Math.max(1, scrollRoom(scroller));
      lastRatio.current = ratio;
      latest.current.onScrollRatio?.(ratio);
      latest.current.onTopLine?.(readingLine(view));
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    latest.current.onTopLine?.(readingLine(view));
    view.focus();

    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', onScroll);
      keepSession(sessionKey, {
        state: view.state,
        env,
        ratio: lastRatio.current,
        snapshot: view.scrollSnapshot(),
        target: lastTarget.current ?? undefined,
      });
      env.current = null;
      envRef.current = null;
      view.destroy();
      viewRef.current = null;
    };
    // The view lives as long as this tab shows this note, which is what the key means.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Which links lead nowhere and what embeds show depend on the other notes.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        view.dispatch({ effects: refreshPreview.of(null) });
      }, REFRESH_DELAY_MS);
    };
    refresh();
    const unsubscribe = latest.current.index.subscribe(refresh);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [notes, listed, latest]);

  // The text changed from outside the editor, or it's our own typing coming back round.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (view.state.doc.toString() === text) echoes.current.length = 0;
    else if (!echoes.current.includes(text)) applyOutsideText(view, text);
  }, [text]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !target || target === lastTarget.current) return;
    lastTarget.current = target;
    const line = targetLine(view.state.doc, target);
    if (line === null) return;
    const pos = view.state.doc.line(line + 1).from;
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
    });
  }, [target]);

  return (
    <div className={styles.editor}>
      <div ref={host} className={styles.host} />
      <button
        type="button"
        className={styles.sourceToggle}
        aria-pressed={source}
        title={source ? 'Back to Live Preview (Cmd+Shift+E)' : 'Show plain markdown (Cmd+Shift+E)'}
        // The caret stays in the note.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (viewRef.current) toggleSource(viewRef.current);
        }}
      >
        Source
      </button>
    </div>
  );
}
