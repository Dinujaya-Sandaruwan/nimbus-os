import { ExternalLink, FileText, Paperclip } from 'lucide-react';
import { useMemo } from 'react';

import { parseNote, sliceBlock, sliceHeading } from '../../shared/markdown/blocks';
import { imageSize, type NoteRef } from '../../shared/markdown/inline';
import { mediaKind } from '../../shared/media';
import { fileName, isNote, noteTitle } from '../../shared/resolve';
import { Skeleton, Spinner } from '../../shared/ui';
import { usePending } from '../../shared/ui/usePending';

import { BlockList } from './Blocks';
import { ReaderContext, useReaderEnv, type ReaderEnv } from './env';
import { footnoteNumbers } from './footnotes';
import { isImagePath } from './images';
import { NoteLink } from './Inlines';
import { useNoteText } from './useNoteText';
import { VaultImage } from './VaultImage';
import { VaultMedia } from './VaultMedia';
import styles from './Reader.module.css';

const MAX_EMBED_DEPTH = 3;

/** What ![[...]] stands for: an image, another note, sound or video, or a file to go and open. */
export function Embed({ noteRef }: { noteRef: NoteRef }) {
  const env = useReaderEnv();
  const to = env.resolve(noteRef.target);
  if (!to) {
    return env.listed ? (
      <span className={styles.missingEmbed}>
        <NoteLink noteRef={noteRef} />
      </span>
    ) : (
      <span className={styles.imagePlaceholder} />
    );
  }
  if (isImagePath(to)) {
    const size = noteRef.alias ? imageSize(noteRef.alias) : null;
    return (
      <VaultImage
        rel={to}
        alt={size ? fileName(to) : (noteRef.alias ?? fileName(to))}
        width={size?.width ?? null}
        height={size?.height ?? null}
      />
    );
  }
  if (isNote(to)) return <NoteEmbed to={to} noteRef={noteRef} />;
  const kind = mediaKind(to);
  if (kind) {
    const size = noteRef.alias ? imageSize(noteRef.alias) : null;
    return (
      <VaultMedia
        rel={to}
        kind={kind}
        name={size ? fileName(to) : (noteRef.alias ?? fileName(to))}
        width={size?.width ?? null}
        fallback={<Attachment rel={to} />}
      />
    );
  }
  return <Attachment rel={to} />;
}

function Attachment({ rel }: { rel: string }) {
  const env = useReaderEnv();
  const { pending, run } = usePending();
  return (
    <button
      type="button"
      className={styles.attachment}
      aria-busy={pending}
      onClick={() => run(() => env.nav.open(rel))}
    >
      <Paperclip size={13} />
      {fileName(rel)}
      {pending ? <Spinner size={12} /> : <ExternalLink size={12} />}
    </button>
  );
}

function NoteEmbed({ to, noteRef }: { to: string; noteRef: NoteRef }) {
  const env = useReaderEnv();
  const looped = to === env.rel || env.stack.includes(to);
  const tooDeep = env.stack.length >= MAX_EMBED_DEPTH;

  const { text, loading } = useNoteText(to, env, looped || tooDeep);

  const part = useMemo(() => {
    if (text === null) return null;
    if (noteRef.heading) return sliceHeading(text, noteRef.heading);
    if (noteRef.block) return sliceBlock(text, noteRef.block);
    return text;
  }, [text, noteRef.heading, noteRef.block]);

  const parsed = useMemo(() => (part === null ? null : parseNote(part)), [part]);

  const inner = useMemo<ReaderEnv>(
    () => ({
      ...env,
      rel: to,
      resolve: env.resolveFrom(to),
      onToggleTask: null,
      stack: [...env.stack, env.rel],
      footnotes: footnoteNumbers(parsed?.footnotes ?? []),
    }),
    [env, to, parsed],
  );

  const title = (
    <div className={styles.embedTitle}>
      <FileText size={13} />
      <NoteLink noteRef={{ ...noteRef, alias: noteRef.alias ?? noteTitle(to) }} />
    </div>
  );

  if (looped || tooDeep) return <div className={styles.embed}>{title}</div>;
  return (
    <div className={styles.embed}>
      {title}
      {loading ? (
        <Skeleton />
      ) : parsed ? (
        <ReaderContext.Provider value={inner}>
          <BlockList blocks={parsed.blocks} />
        </ReaderContext.Provider>
      ) : (
        <p className={styles.embedMissing}>
          {text === null
            ? 'This note can’t be shown.'
            : `There’s no “${noteRef.heading ?? noteRef.block ?? ''}” in this note.`}
        </p>
      )}
    </div>
  );
}
