import { forceParsing } from '@codemirror/language';
import { Transaction, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type RefObject,
} from 'react';

import { useLatest } from '@/hooks/useLatest';

import type { BlockDrawer } from '../../shared/blockDrawer';
import type { VaultIndex } from '../../shared/data/VaultIndex';
import { PreviewContext } from '../../shared/preview';
import {
  watchMoves,
  type Arrival,
  type LeftView,
  type ScrollAnchor,
} from '../../shared/scrollAnchor';
import { NOTE_END, READING_LINE } from '../../shared/topLine';
import type { NoteTarget, VaultIo, VaultNavigator } from '../../shared/types';

import { codeBlockAt, type CodeBlockSpan } from './commands';
import { refreshPreview, type EditorEnv, type EnvRef } from './env';
import {
  createNoteState,
  externalEdit,
  isSourceMode,
  rememberSource,
  runEditorAction,
  type EditorAction,
} from './extensions';
import styles from './NoteEditor.module.css';
import { keepSession, minimalChange, takeSession } from './sessions';
import { isHeadingLine, targetLine, wordsInLine } from './target';

/** For things outside the editor that write into the note where the caret is. */
export interface NoteEditorHandle {
  rel: string;
  /** Works out the changes from the note and selection as they are; undo takes them back. */
  edit(
    build: (
      text: string,
      selection: { from: number; to: number; code: CodeBlockSpan | null },
    ) => readonly { from: number; to: number; insert: string; tail?: number }[],
  ): void;
  run(action: EditorAction): void;
}

export interface NoteEditorProps {
  text: string;
  onChange: (text: string) => void;
  notes: readonly string[];
  /** Where to start. Asked as the view appears, by when the last view has said where it was. */
  arrival?: ((width: number) => Arrival | null) | undefined;
  /** Says where the note was left, for carrying over to the other view. */
  onLeave?: ((view: LeftView, moved: boolean) => void) | undefined;
  /** Tells the outline where the reading has got to. */
  onTopLine?: ((line: number) => void) | undefined;
  target?: NoteTarget | null | undefined;
  /** Which tab and note this is, so undo and the caret come back when it does. */
  sessionKey: string;
  rel: string;
  root: string;
  io: Pick<VaultIo, 'read'>;
  index: Pick<VaultIndex, 'subscribe' | 'textOf' | 'getSnapshot'>;
  nav: VaultNavigator;
  resolve: (target: string) => string | null;
  listed: boolean;
  /** Draws what the reader draws, for the blocks shown in place of their source. */
  draw?: BlockDrawer | undefined;
  handle?: RefObject<NoteEditorHandle | null> | undefined;
  /** Something asked for before this view existed, to do as it appears. */
  takeAction?: (() => EditorAction | null) | undefined;
  /** Words typed for this note before this view existed, to carry on from. */
  takeTyped?: (() => string) | undefined;
  /** Says which way the note's being shown, on opening and whenever that changes. */
  onSourceMode?: ((source: boolean) => void) | undefined;
}

/** Embeds and link colours needn't follow every note the index reads as it starts. */
const REFRESH_DELAY_MS = 150;

/** What a jump to a heading leaves above it. */
const HEADING_MARGIN = 24;

/** How many of our own edits can still be on their way back through the store. */
const MAX_ECHOES = 8;

/** Parse time allowed before the first paint, so a note doesn't show as raw markup first. */
const FIRST_PARSE_MS = 50;

/** How many frames to keep a line in place while the heights around it become real ones. */
const SETTLING_FRAMES = 3;

function readingLine(view: EditorView): number {
  const { scrollTop, scrollHeight, clientHeight } = view.scrollDOM;
  if (scrollHeight > clientHeight && scrollTop + clientHeight >= scrollHeight - 2) return NOTE_END;
  const height = scrollTop + clientHeight * READING_LINE - view.documentPadding.top;
  return view.state.doc.lineAt(view.lineBlockAtHeight(Math.max(0, height)).from).number - 1;
}

/** The line at the reading line, and how far down the view its text starts. */
function anchorOf(view: EditorView): ScrollAnchor {
  const { scrollTop, clientHeight } = view.scrollDOM;
  if (scrollTop <= 1) return 'top';
  const height = scrollTop + clientHeight * READING_LINE - view.documentPadding.top;
  const block = view.lineBlockAtHeight(Math.max(0, height));
  const top = view.coordsAtPos(block.from, 1)?.top ?? view.documentTop + block.top;
  return {
    line: view.state.doc.lineAt(block.from).number - 1,
    offset: top - view.scrollDOM.getBoundingClientRect().top,
  };
}

/** Lands on a line by CodeMirror's own scrolling, which measures what it lands on first. */
function scrollToAnchor(doc: Text, anchor: { line: number; offset: number }) {
  const line = doc.line(Math.min(doc.lines, anchor.line + 1));
  return EditorView.scrollIntoView(line.from, { y: 'start', yMargin: anchor.offset });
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
  const { text, notes, listed, target, sessionKey, handle, rel } = props;
  const previews = useContext(PreviewContext);
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const envRef = useRef<EnvRef | null>(null);
  const echoes = useRef<string[]>([]);
  const lastTarget = useRef<NoteTarget | null | undefined>(undefined);
  const latest = useLatest(props);

  useImperativeHandle(
    handle,
    () => ({
      rel,
      edit(build) {
        const view = viewRef.current;
        if (!view) return;
        const { state } = view;
        const { from, to } = state.selection.main;
        const code = codeBlockAt(state, to) ?? codeBlockAt(state, from);
        const built = build(state.doc.toString(), { from, to, code });
        const changes = state.changes(built);
        const main = built.find((change) => change.tail !== undefined);
        view.dispatch({
          changes,
          selection: {
            anchor: main ? changes.mapPos(main.to, 1) - (main.tail ?? 0) : changes.mapPos(to, 1),
          },
          scrollIntoView: true,
          userEvent: 'input.paste',
        });
        view.focus();
      },
      run(action) {
        if (viewRef.current) runEditorAction(viewRef.current, action);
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
    draw: props.draw ?? null,
    resolve: props.resolve,
    listed,
    notes,
    onChange(changed) {
      echoes.current.push(changed);
      if (echoes.current.length > MAX_ECHOES) echoes.current.shift();
      latest.current.onChange(changed);
    },
    onSourceChange(next) {
      rememberSource(next);
      latest.current.onSourceMode?.(next);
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

    const start = latest.current.arrival?.(parent.clientWidth) ?? null;
    const state = session?.state ?? createNoteState(text, env);
    const anchor = start && start.anchor !== 'top' ? start.anchor : null;
    const exactly = session && start?.exact !== null && start?.exact !== undefined;
    const view = new EditorView({
      state,
      parent,
      // Back to the exact pixel, unless the reader has moved the note on in between.
      scrollTo: exactly ? session.snapshot : anchor ? scrollToAnchor(state.doc, anchor) : undefined,
    });
    viewRef.current = view;
    lastTarget.current = session?.target;
    const startDoc = view.state.doc;
    latest.current.onSourceMode?.(isSourceMode(view.state));
    if (!echoes.current.includes(text)) applyOutsideText(view, text);
    forceParsing(view, view.state.doc.length, FIRST_PARSE_MS);

    const scroller = view.scrollDOM;
    const moves = watchMoves(scroller);
    let frame = 0;
    if (anchor && !exactly) {
      // Heights elsewhere are guesses until CM has measured what's on screen, so go on
      // landing on the line for a moment, unless the reader has started scrolling.
      let frames = SETTLING_FRAMES;
      const settle = () => {
        if (moves.touched() || frames-- <= 0) return;
        view.dispatch({ effects: scrollToAnchor(view.state.doc, anchor) });
        frame = requestAnimationFrame(settle);
      };
      frame = requestAnimationFrame(settle);
    }
    const onScroll = () => latest.current.onTopLine?.(readingLine(view));
    scroller.addEventListener('scroll', onScroll, { passive: true });
    latest.current.onTopLine?.(readingLine(view));
    // A note that's just been made is having its name typed, and an editor arriving mustn't end that.
    if (!view.dom.ownerDocument.activeElement?.matches('[data-note-title], [data-typing-hold]')) {
      view.focus();
    }
    const waiting = latest.current.takeAction?.();
    if (waiting) runEditorAction(view, waiting);
    const typed = latest.current.takeTyped?.();
    if (typed) {
      const end = view.state.doc.length;
      // The text prop is about to be seen as out of date, not as a change from outside.
      echoes.current.push(text);
      view.dispatch({
        changes: { from: end, insert: typed },
        selection: { anchor: end + typed.length },
        userEvent: 'input.type',
        scrollIntoView: true,
      });
      view.focus();
    }

    return () => {
      cancelAnimationFrame(frame);
      moves.stop();
      scroller.removeEventListener('scroll', onScroll);
      // The latest is the point: the props as they are on leaving, not on arriving.
      latest.current.onLeave?.(
        { anchor: anchorOf(view), scrollTop: scroller.scrollTop, width: parent.clientWidth },
        moves.moved() || view.state.doc !== startDoc,
      );
      // Under the name it has now, which a rename may have changed since it opened.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      keepSession(latest.current.sessionKey, {
        state: view.state,
        env,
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
    const words = wordsInLine(view.state.doc.line(line + 1).text, target.find);
    view.dispatch({
      selection: words ? { anchor: pos + words[0], head: pos + words[1] } : { anchor: pos },
      // A heading goes to the top, past the reading line, so the outline marks that one as here.
      effects: isHeadingLine(view.state.doc.line(line + 1).text)
        ? EditorView.scrollIntoView(pos, { y: 'start', yMargin: HEADING_MARGIN })
        : EditorView.scrollIntoView(pos, { y: 'center' }),
      // A place to go to, like a Find match, so it doesn't open up what's there.
      userEvent: 'select.search',
    });
  }, [target]);

  return (
    <div className={styles.editor}>
      <div ref={host} className={styles.host} />
    </div>
  );
}
