import { useRef, useState } from 'react';

import { bookFromName, generatedCover } from '@/system/books/covers';
import type { FileEntry } from '@/system/fs';

import styles from './BookCover.module.css';
import { useCover } from './useThumbnails';

/** The shape of a book, until the cover says what shape this one is. */
const BOOK_RATIO = 2 / 3;
/** Below this the slot is a list row's. */
const SMALL = 32;

/** Cover shapes already seen, so that coming back to a folder draws them right at once. */
const ratios = new Map<string, number>();

interface BookCoverProps {
  entry: FileEntry;
  /** The room there is. The cover fills it without stretching, standing on its bottom edge. */
  width: number;
  height: number;
}

/** A book's cover, as it would sit on a shelf. */
export function BookCover({ entry, width, height }: BookCoverProps) {
  const slot = useRef<HTMLSpanElement>(null);
  const found = useCover(entry, slot);
  const [broken, setBroken] = useState<string | null>(null);
  const [, setDrawn] = useState(0);

  // A cover that turns out not to be an image is as good as no cover.
  const generated =
    found && found === broken
      ? generatedCover(bookFromName(entry.name).title, bookFromName(entry.name).author)
      : null;
  const src = generated ?? found;
  const ratio = src ? ratios.get(src) : undefined;

  const shape = ratio ?? BOOK_RATIO;
  const bookHeight = Math.min(height, width / shape);

  return (
    <span
      ref={slot}
      className={styles.slot}
      style={{ width, height }}
      data-small={height < SMALL || undefined}
    >
      <span
        className={styles.book}
        style={{ width: bookHeight * shape, height: bookHeight }}
        data-book
        data-loaded={ratio !== undefined || undefined}
      >
        {src && (
          <img
            src={src}
            alt=""
            draggable={false}
            onLoad={({ currentTarget: image }) => {
              if (image.naturalWidth && image.naturalHeight) {
                ratios.set(src, image.naturalWidth / image.naturalHeight);
                setDrawn((count) => count + 1);
              }
            }}
            onError={() => setBroken(src)}
          />
        )}
      </span>
    </span>
  );
}
