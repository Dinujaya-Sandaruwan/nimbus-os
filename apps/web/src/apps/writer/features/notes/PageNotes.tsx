import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';

import { pageAt, textEnd } from '../../shared/editor/pages';
import { useStoryEditor } from '../../shared/editor/story';
import { useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';

import { markStyle, noteElement } from './noteDom';
import styles from './Notes.module.css';
import { noteSource, noteStoryName, notesIn, parseNoteStoryName, type Note } from './notes';

/** A note being typed in, in place of its printed text. */
function NoteEditor({ pos }: { pos: number }) {
  const mount = useRef<HTMLDivElement>(null);
  const source = useMemo(() => noteSource(pos), [pos]);
  useStoryEditor(mount, source);
  return <div ref={mount} />;
}

/** A note as it prints, drawn from its reference's attributes. */
function NoteText({ note }: { note: Note }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    host.current?.replaceChildren(noteElement(note.node, note.mark));
  }, [note.node, note.mark]);
  return <div ref={host} />;
}

/** The notes in one area, each opened to type in with a double-click, as in Word. */
function NoteList({ notes, open }: { notes: Note[]; open: number | null }) {
  const set = useWriter((state) => state.set);
  return notes.map((note) => {
    const editing = open === note.pos;
    return (
      <div
        key={note.pos}
        className={styles.note}
        data-editing={editing || undefined}
        // Keeps the cursor where it is in the body until a double-click.
        onMouseDown={(event) => {
          if (!editing) event.preventDefault();
        }}
        onDoubleClick={() => {
          if (!editing) set({ storyName: noteStoryName(note.pos) });
        }}
      >
        {editing ? (
          <div className={styles.text} style={markStyle(note.mark) as CSSProperties}>
            <NoteEditor pos={note.pos} />
          </div>
        ) : (
          <NoteText note={note} />
        )}
      </div>
    );
  });
}

/**
 * One page's notes: the footnotes referred to on it, at the foot of its
 * text, and on the last page the endnotes, under the text.
 */
export function PageNotes({ index, count }: { index: number; count: number }) {
  const editor = useWriter((state) => state.editor);
  const open = parseNoteStoryName(useWriter((state) => state.storyName));
  const notes = useMemo(() => notesIn(editor.doc), [editor.doc]);
  const setup = docAttrs(editor.doc).page;
  const { margins } = setup;
  const number = index + 1;
  const feet = notes.filter((note) => note.kind === 'foot' && pageAt(editor, note.pos) === number);
  const ends = number === count ? notes.filter((note) => note.kind === 'end') : [];
  const side: CSSProperties = {
    left: `${margins.left + margins.gutter}pt`,
    width: `${textWidth(setup)}pt`,
  };

  return (
    <>
      {feet.length > 0 && (
        <div
          className={styles.area}
          style={{ ...side, bottom: `${margins.bottom}pt` }}
          data-story-zone="footnotes"
        >
          <div className={styles.separator} />
          <NoteList notes={feet} open={open} />
        </div>
      )}
      {ends.length > 0 && (
        <div
          className={styles.area}
          style={{ ...side, top: `calc(${margins.top}pt + ${textEnd(editor)}px)` }}
          data-story-zone="endnotes"
        >
          <div className={styles.separator} />
          <NoteList notes={ends} open={open} />
        </div>
      )}
    </>
  );
}
