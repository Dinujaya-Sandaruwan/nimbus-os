import { Check, Pencil, RotateCcw, SendHorizontal, Trash2 } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

import { formatRelative } from '@/lib/time';

import type { CommentPost, CommentThread } from '../../shared/model/comment';
import { useSheetsStore } from '../../shared/store/store';

import styles from './Comments.module.css';
import { deletePost, editPost, postComment, resolveThread } from './comments';
import type { NotePlace } from './notes';

const AVATAR_COLORS = ['#6b4fbb', '#0f7b6c', '#c4314b', '#ca5010', '#2b579a', '#5c2e91'];

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (
    <span
      className={styles.avatar}
      style={{ background: AVATAR_COLORS[hash % AVATAR_COLORS.length] }}
      aria-hidden
    >
      {initials || '?'}
    </span>
  );
}

/** A box to type a post in: Ctrl+Enter or the button posts, Escape gives up. */
function Composer({
  label,
  initial = '',
  autoFocus,
  onPost,
  onCancel,
}: {
  label: string;
  initial?: string;
  autoFocus?: boolean;
  onPost: (text: string) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  const empty = !text.trim();
  const send = () => {
    if (empty) return;
    onPost(text);
    setText('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      send();
    } else if (event.key === 'Escape') onCancel?.();
  };
  return (
    <div className={styles.composer}>
      <textarea
        className={styles.input}
        aria-label={label}
        placeholder={label}
        value={text}
        rows={2}
        spellCheck={false}
        autoFocus={autoFocus}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className={styles.composerButtons}>
        {onCancel && (
          <button type="button" className={styles.textButton} onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="button"
          className={styles.send}
          aria-label="Post"
          title="Post (Ctrl+Enter)"
          disabled={empty}
          onClick={send}
        >
          <SendHorizontal size={14} />
        </button>
      </div>
    </div>
  );
}

function Post({
  post,
  first,
  place,
  thread,
  interactive,
}: {
  post: CommentPost;
  first: boolean;
  place: NotePlace;
  thread: CommentThread;
  interactive: boolean;
}) {
  const store = useSheetsStore();
  const [editing, setEditing] = useState(false);
  const what = first ? 'thread' : 'reply';
  return (
    <div className={styles.post} role="article" aria-label={`Comment by ${post.author}`}>
      <div className={styles.header}>
        <Avatar name={post.author} />
        <div className={styles.byline}>
          <span className={styles.author}>{post.author || 'Unknown'}</span>
          <time className={styles.date} dateTime={post.date}>
            {formatRelative(Date.parse(post.date))}
          </time>
        </div>
        {interactive && (
          <div className={styles.actions}>
            {first && (
              <button
                type="button"
                className={styles.icon}
                aria-label={thread.resolved ? 'Reopen thread' : 'Resolve thread'}
                title={thread.resolved ? 'Reopen thread' : 'Resolve thread'}
                onClick={() => resolveThread(store, place, !thread.resolved)}
              >
                {thread.resolved ? <RotateCcw size={13} /> : <Check size={13} />}
              </button>
            )}
            {!thread.resolved && (
              <button
                type="button"
                className={styles.icon}
                aria-label={first ? 'Edit comment' : 'Edit reply'}
                title="Edit"
                onClick={() => setEditing(true)}
              >
                <Pencil size={13} />
              </button>
            )}
            <button
              type="button"
              className={styles.icon}
              aria-label={`Delete ${what}`}
              title={`Delete ${what}`}
              onClick={() => deletePost(store, place, post.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>
      {editing ? (
        <Composer
          label="Edit text"
          initial={post.text}
          autoFocus
          onPost={(text) => {
            editPost(store, place, post.id, text);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className={styles.body}>{post.text}</div>
      )}
    </div>
  );
}

/**
 * A comment thread as its card shows it: each post with its author and
 * when it was posted, and, where it can be typed in, a box to start the
 * thread or reply, with Resolve, Edit and Delete beside the posts.
 */
export function CommentThreadView({
  place,
  thread,
  interactive,
  autoFocus,
  onCancel,
}: {
  place: NotePlace;
  thread: CommentThread | undefined;
  interactive: boolean;
  autoFocus?: boolean;
  /** Escape and a new thread's Cancel. */
  onCancel?: () => void;
}) {
  const store = useSheetsStore();
  const post = (text: string) => postComment(store, place, text);
  if (!thread)
    return interactive ? (
      <Composer
        label="Start a conversation"
        autoFocus={autoFocus}
        onPost={post}
        onCancel={onCancel}
      />
    ) : null;
  return (
    <div className={`${styles.thread} ${thread.resolved ? styles.resolved : ''}`}>
      {thread.posts.map((each, index) => (
        <Post
          key={each.id}
          post={each}
          first={index === 0}
          place={place}
          thread={thread}
          interactive={interactive}
        />
      ))}
      {thread.resolved ? (
        <div className={styles.status}>Resolved</div>
      ) : (
        interactive && (
          <Composer label="Reply" autoFocus={autoFocus} onPost={post} onCancel={onCancel} />
        )
      )}
    </div>
  );
}
