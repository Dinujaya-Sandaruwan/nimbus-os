import { Check, Heart } from 'lucide-react';
import type { CSSProperties } from 'react';

import type { FileEntry } from '@/system/fs';

import { Spinner } from '../../shared/ui';
import { useDelayed } from '../../shared/usePending';

import styles from './Library.module.css';
import type { ShelfBook } from './sort';
import { useCover } from './useCover';

interface Props {
  book: ShelfBook;
  entry: FileEntry | undefined;
  opening: boolean;
  onOpen: (book: ShelfBook, from: HTMLElement) => void;
  onFavourite: (book: ShelfBook) => void;
  /** Stagger for the first appearance. */
  style?: CSSProperties;
}

export function BookCard({ book, entry, opening, onOpen, onFavourite, style }: Props) {
  const [coverRef, image] = useCover(entry, book.title, book.author);
  const percent = Math.round(book.state.progress * 100);
  const showSpinner = useDelayed(opening);
  return (
    <div className={styles.card} style={style} data-opening={opening || undefined}>
      <div className={styles.coverWrap} ref={coverRef} data-book-card={book.id}>
        <button
          type="button"
          className={styles.cover}
          title={book.author ? `${book.title} by ${book.author}` : book.title}
          aria-busy={opening}
          onClick={(event) => {
            onOpen(book, event.currentTarget);
          }}
        >
          {image ? (
            <img src={image} alt="" draggable={false} className={styles.coverImage} />
          ) : (
            <span className={styles.coverBlank} />
          )}
          <span className={styles.coverSpine} />
          {showSpinner && (
            <span className={styles.coverBusy}>
              <Spinner size={22} />
            </span>
          )}
          {book.state.finished && (
            <span className={styles.finishedBadge} title="Finished">
              <Check size={12} strokeWidth={3} />
            </span>
          )}
        </button>
        <button
          type="button"
          className={styles.favourite}
          data-on={book.state.favourite || undefined}
          aria-label={book.state.favourite ? 'Remove from Favourites' : 'Add to Favourites'}
          aria-pressed={book.state.favourite}
          onClick={() => {
            onFavourite(book);
          }}
        >
          <Heart size={14} fill={book.state.favourite ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className={styles.cardText}>
        <div className={styles.cardTitle}>{book.title}</div>
        <div className={styles.cardAuthor}>{book.author || ' '}</div>
        <div className={styles.progressRow}>
          {book.state.finished ? (
            <span className={styles.progressLabel}>Finished</span>
          ) : percent > 0 ? (
            <>
              <span className={styles.progressTrack}>
                <span className={styles.progressFill} style={{ width: `${String(percent)}%` }} />
              </span>
              <span className={styles.progressLabel}>{percent}%</span>
            </>
          ) : (
            <span className={styles.progressLabel}>{book.format === 'pdf' ? 'PDF' : 'New'}</span>
          )}
        </div>
      </div>
    </div>
  );
}
