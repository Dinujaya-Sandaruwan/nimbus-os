import { TaskPane } from '@/components/office/TaskPane';

import { cellName } from '../../shared/model/address';
import { commentsInOrder } from '../../shared/model/comment';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { CommentThreadView } from './CommentThreadView';
import styles from './Comments.module.css';

/**
 * Review > Show Comments: every thread on the active sheet, in reading
 * order, each under its cell's address, which selects the cell. Threads
 * can be replied to, resolved, edited and deleted from here too.
 */
export function CommentsPane({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const active = useSheets((state) => state.selection.active);
  useSheets((state) => state.revision);
  const threads = commentsInOrder(sheet.comments ?? []);
  return (
    <TaskPane title="Comments" onClose={onClose}>
      {threads.length ? (
        <div className={styles.paneList}>
          {threads.map((thread) => {
            const place = { sheetId: sheet.id, row: thread.row, col: thread.col };
            const name = cellName(thread.row, thread.col);
            const current = thread.row === active.row && thread.col === active.col;
            return (
              <section
                key={thread.posts[0]?.id ?? name}
                className={`${styles.paneCard} ${current ? styles.paneCardActive : ''}`}
                aria-label={`Comments on ${name}`}
              >
                <button
                  type="button"
                  className={styles.place}
                  title={`Go to ${name}`}
                  onClick={() => store.getState().select(cellSelection(thread.row, thread.col))}
                >
                  {name}
                </button>
                <CommentThreadView place={place} thread={thread} interactive />
              </section>
            );
          })}
        </div>
      ) : (
        <p className={styles.empty}>No comments</p>
      )}
    </TaskPane>
  );
}
