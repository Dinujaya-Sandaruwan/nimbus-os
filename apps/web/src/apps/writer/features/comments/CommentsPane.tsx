import { CircleCheck, MessageSquarePlus, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import { DialogButton } from '@/components/office/Dialog';
import { TaskPane } from '@/components/office/TaskPane';

import { useWriter } from '../../shared/editor/store';
import type { CommentReply, CommentThread } from '../../shared/model/types';

import {
  commentAt,
  commentSpans,
  commentTime,
  deleteComment,
  editComment,
  isDraft,
  newComment,
  paragraphsOf,
  replyTo,
  resolveComment,
  selectComment,
  threadsOf,
} from './comments';
import styles from './CommentsPane.module.css';
import { currentAuthor, insertComment } from './plugin';

/**
 * Word's Comments pane: every conversation in the document, in the order
 * of the text they're on, to write, reply to, resolve or delete. The one
 * the cursor is in stands out.
 */
export function CommentsPane({ onClose }: { onClose: () => void }) {
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);
  const story = useWriter((state) => state.story !== null);
  const spans = useMemo(() => commentSpans(editor.doc), [editor.doc]);
  const threads = threadsOf(editor.doc);
  const listed = spans.flatMap((span) => threads[span.id] ?? []);
  const active = commentAt(editor);

  return (
    <TaskPane title="Comments" onClose={onClose}>
      <div className={styles.bar}>
        <button
          type="button"
          className={styles.new}
          disabled={story || !newComment(currentAuthor())(editor)}
          onClick={() => run(insertComment, false)}
        >
          <MessageSquarePlus size={14} />
          New
        </button>
      </div>
      {listed.length ? (
        <ul className={styles.list}>
          {listed.map((thread) => (
            <CommentCard key={thread.id} thread={thread} active={thread.id === active} />
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>
          No comments yet. Select some text and choose New to start a conversation.
        </p>
      )}
    </TaskPane>
  );
}

/** The whole comment, its first entry, as opposed to a reply in it. */
const HEAD = '';

function CommentCard({ thread, active }: { thread: CommentThread; active: boolean }) {
  const run = useWriter((state) => state.run);
  const draft = isDraft(thread);
  const view = useWriter((state) => state.view);
  const [editing, setEditing] = useState<string | null>(null);
  const id = thread.id;

  // Posting or cancelling goes back to the document, as in Word.
  const save = (text: string, replyId?: string) => {
    run(editComment(id, paragraphsOf(text), replyId));
    setEditing(null);
  };
  const cancel = () => {
    setEditing(null);
    view?.focus();
  };

  return (
    <li
      className={styles.card}
      data-active={active || undefined}
      data-resolved={thread.resolved || undefined}
      aria-label={`Comment by ${thread.author}`}
      onClick={(event) => {
        // Clicking the card, not a control on it, selects the text it's on.
        if ((event.target as HTMLElement).closest('button, textarea')) return;
        run(selectComment(id), false);
      }}
    >
      <Entry
        entry={thread}
        editing={draft || editing === HEAD}
        postLabel={draft ? 'Post' : 'Save'}
        onEdit={() => setEditing(HEAD)}
        onSave={(text) => save(text)}
        onCancel={() => {
          // A comment never written goes when it's cancelled, as in Word.
          if (draft) run(deleteComment(id));
          cancel();
        }}
        onDelete={() => run(deleteComment(id), false)}
        deleteLabel="Delete thread"
        actions={
          !draft && (
            <IconButton
              label={thread.resolved ? 'Reopen' : 'Resolve thread'}
              onClick={() => run(resolveComment(id, !thread.resolved), false)}
            >
              {thread.resolved ? <RotateCcw size={14} /> : <CircleCheck size={14} />}
            </IconButton>
          )
        }
      />
      {thread.replies.map((reply) => (
        <Entry
          key={reply.id}
          entry={reply}
          reply
          editing={editing === reply.id}
          postLabel="Save"
          onEdit={() => setEditing(reply.id)}
          onSave={(text) => save(text, reply.id)}
          onCancel={cancel}
          onDelete={() => run(deleteComment(id, reply.id), false)}
          deleteLabel="Delete reply"
        />
      ))}
      {thread.resolved ? (
        <div className={styles.resolved}>Resolved</div>
      ) : (
        !draft && (
          <ReplyBox
            onReply={(text) => run(replyTo(id, currentAuthor(), paragraphsOf(text)))}
            onCancel={() => view?.focus()}
          />
        )
      )}
    </li>
  );
}

/** A picture of initials, coloured by who wrote the comment, as Word draws one. */
function Avatar({ name, initials }: { name: string; initials: string }) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return (
    <span className={styles.avatar} style={{ background: `hsl(${hash} 45% 45%)` }} aria-hidden>
      {initials.slice(0, 2)}
    </span>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.icon}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** One entry in a conversation: the comment or a reply, read or being written. */
function Entry({
  entry,
  reply = false,
  editing,
  postLabel,
  onEdit,
  onSave,
  onCancel,
  onDelete,
  deleteLabel,
  actions,
}: {
  entry: CommentReply;
  reply?: boolean;
  editing: boolean;
  postLabel: string;
  onEdit: () => void;
  onSave: (text: string) => void;
  onCancel: () => void;
  onDelete: () => void;
  deleteLabel: string;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.entry} data-reply={reply || undefined}>
      <div className={styles.head}>
        <Avatar name={entry.author} initials={entry.initials} />
        <div className={styles.who}>
          <span className={styles.author}>{entry.author}</span>
          <span className={styles.time}>{commentTime(entry.date)}</span>
        </div>
        {!editing && (
          <div className={styles.actions}>
            {actions}
            <IconButton label="Edit comment" onClick={onEdit}>
              <Pencil size={14} />
            </IconButton>
            <IconButton label={deleteLabel} onClick={onDelete}>
              <Trash2 size={14} />
            </IconButton>
          </div>
        )}
      </div>
      {editing ? (
        <CommentBox
          initial={entry.text.join('\n')}
          placeholder={postLabel === 'Post' ? 'Start a conversation' : 'Edit comment'}
          postLabel={postLabel}
          onPost={onSave}
          onCancel={onCancel}
        />
      ) : (
        <div className={styles.text}>
          {entry.text.map((line, index) => (
            <p key={index}>{line || ' '}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/** A box to write in: Ctrl+Enter posts and Esc cancels, as in Word's comments. */
function CommentBox({
  initial,
  placeholder,
  postLabel,
  onPost,
  onCancel,
}: {
  initial: string;
  placeholder: string;
  postLabel: string;
  onPost: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const empty = !text.trim();
  return (
    <div className={styles.box}>
      <textarea
        className={styles.input}
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        rows={2}
        autoFocus
        onFocus={(event) => event.target.select()}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !empty) {
            event.preventDefault();
            onPost(text);
          } else if (event.key === 'Escape') {
            event.stopPropagation();
            onCancel();
          }
        }}
      />
      <div className={styles.buttons}>
        <DialogButton primary disabled={empty} onClick={() => onPost(text)}>
          {postLabel}
        </DialogButton>
        <DialogButton onClick={onCancel}>Cancel</DialogButton>
      </div>
    </div>
  );
}

/** Reply: a line that opens into a box when it's clicked in. */
function ReplyBox({
  onReply,
  onCancel,
}: {
  onReply: (text: string) => void;
  onCancel: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" className={styles.reply} onClick={() => setOpen(true)}>
        Reply
      </button>
    );
  return (
    <CommentBox
      initial=""
      placeholder="Reply"
      postLabel="Reply"
      onPost={(text) => {
        onReply(text);
        setOpen(false);
      }}
      onCancel={() => {
        setOpen(false);
        onCancel();
      }}
    />
  );
}
