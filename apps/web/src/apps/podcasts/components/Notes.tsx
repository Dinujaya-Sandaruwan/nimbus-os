import { Fragment, type ReactNode } from 'react';

import type { Note } from '../feeds/notes';
import styles from '../Pages.module.css';

import { openLink } from './links';

function render(notes: Note[], onSeek: ((seconds: number) => void) | undefined): ReactNode {
  return notes.map((note, index) => {
    switch (note.kind) {
      case 'text':
        return <Fragment key={index}>{note.text}</Fragment>;
      case 'break':
        return <br key={index} />;
      case 'time':
        return onSeek ? (
          <button
            key={index}
            type="button"
            className={styles.timeLink}
            title={`Play from ${note.text}`}
            onClick={() => onSeek(note.seconds)}
          >
            {note.text}
          </button>
        ) : (
          <Fragment key={index}>{note.text}</Fragment>
        );
      case 'link':
        return (
          <a
            key={index}
            href={note.href}
            title={note.href}
            onClick={(event) => {
              event.preventDefault();
              openLink(note.href);
            }}
          >
            {render(note.children, onSeek)}
          </a>
        );
      case 'strong':
        return <strong key={index}>{render(note.children, onSeek)}</strong>;
      case 'em':
        return <em key={index}>{render(note.children, onSeek)}</em>;
      case 'p':
        return <p key={index}>{render(note.children, onSeek)}</p>;
      case 'ul':
        return <ul key={index}>{render(note.children, onSeek)}</ul>;
      case 'ol':
        return <ol key={index}>{render(note.children, onSeek)}</ol>;
      case 'li':
        return <li key={index}>{render(note.children, onSeek)}</li>;
      case 'quote':
        return <blockquote key={index}>{render(note.children, onSeek)}</blockquote>;
      case 'heading':
        return <h4 key={index}>{render(note.children, onSeek)}</h4>;
    }
  });
}

/**
 * Show notes, drawn from the safe note tree. Timestamps play the episode
 * from that point when `onSeek` is given.
 */
export function Notes({
  notes,
  onSeek,
  className,
}: {
  notes: Note[];
  onSeek?: (seconds: number) => void;
  className?: string;
}) {
  return <div className={`${styles.notes} ${className ?? ''}`}>{render(notes, onSeek)}</div>;
}
