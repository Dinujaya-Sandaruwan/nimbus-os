import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useEscape } from '@/hooks/useEscape';
import { FileIcon } from '@/icons/files/FileIcon';
import { formatBytes } from '@/lib/format';
import { isBook } from '@/system/books/covers';
import { fs, type FileEntry } from '@/system/fs';
import { isTextual, typeOfEntry } from '@/system/fs/types';

import { BookCover } from './BookCover';
import styles from './Files.module.css';

const TEXT_LIMIT = 128 * 1024;
const MEDIA_LIMIT = 64 * 1024 * 1024;

type Content =
  | { kind: 'loading' }
  | { kind: 'text'; text: string; truncated: boolean }
  | { kind: 'media'; url: string; type: 'image' | 'audio' | 'video' }
  | { kind: 'info' };

function useContent(entry: FileEntry): Content {
  const [content, setContent] = useState<Content>({ kind: 'loading' });

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    const type = typeOfEntry(entry);
    const load = async (): Promise<Content> => {
      if (isTextual(type.category) && entry.size <= 4 * 1024 * 1024) {
        const data = await fs.read(entry.path);
        return {
          kind: 'text',
          text: new TextDecoder().decode(data.subarray(0, TEXT_LIMIT)),
          truncated: data.length > TEXT_LIMIT,
        };
      }
      if (type.category === 'video') {
        // A film held outside memory plays from its own address, however big it is.
        const direct = await fs.streamUrl(entry.path);
        if (direct) return { kind: 'media', url: direct, type: 'video' };
      }
      if (
        (type.category === 'image' || type.category === 'audio' || type.category === 'video') &&
        entry.size <= MEDIA_LIMIT
      ) {
        const data = await fs.read(entry.path);
        url = URL.createObjectURL(new Blob([data], { type: type.mime }));
        return { kind: 'media', url, type: type.category };
      }
      return { kind: 'info' };
    };
    load().then(
      (result) => !cancelled && setContent(result),
      () => !cancelled && setContent({ kind: 'info' }),
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [entry]);

  return content;
}

interface QuickLookProps {
  entry: FileEntry;
  home: string;
  onClose: () => void;
  onOpen: () => void;
}

/** A floating preview of the selected file (Space in Files). */
export function QuickLook({ entry, home, onClose, onOpen }: QuickLookProps) {
  const content = useContent(entry);
  const type = typeOfEntry(entry);

  useEscape(onClose);

  return (
    <motion.div
      className={styles.quickLookBackdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      // It's gone as soon as it's dismissed, so a click during the fade reaches what's underneath.
      exit={{ opacity: 0, pointerEvents: 'none' }}
      onClick={onClose}
    >
      <motion.div
        className={styles.quickLook}
        role="dialog"
        aria-label={`Preview of ${entry.name}`}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.quickLookHeader}>
          <button type="button" aria-label="Close preview" onClick={onClose}>
            <X size={14} />
          </button>
          <span>{entry.name}</span>
          <button type="button" className={styles.quickLookOpen} onClick={onOpen}>
            Open
          </button>
        </header>
        <div className={styles.quickLookBody}>
          {content.kind === 'loading' && <div className={styles.quickLookInfo}>Loading…</div>}
          {content.kind === 'text' && (
            <pre className={styles.quickLookText}>
              {content.text}
              {content.truncated && '\n…'}
            </pre>
          )}
          {content.kind === 'media' && content.type === 'image' && (
            <img src={content.url} alt={entry.name} />
          )}
          {content.kind === 'media' && content.type === 'audio' && (
            <div className={styles.quickLookInfo}>
              <FileIcon entry={entry} size={128} home={home} />
              <audio src={content.url} controls autoPlay />
            </div>
          )}
          {content.kind === 'media' && content.type === 'video' && (
            <video src={content.url} controls autoPlay />
          )}
          {content.kind === 'info' && (
            <div className={styles.quickLookInfo}>
              {isBook(entry) ? (
                <BookCover entry={entry} width={220} height={320} />
              ) : (
                <FileIcon entry={entry} size={128} home={home} />
              )}
              <strong>{entry.name}</strong>
              <span>
                {type.kind}
                {type.category !== 'folder' && ` — ${formatBytes(entry.size)}`}
              </span>
              <span>Modified {new Date(entry.mtime).toLocaleString()}</span>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
