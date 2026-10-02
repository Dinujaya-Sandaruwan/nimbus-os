import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, ListPicker, Radio } from '@/components/office/DialogFields';

import { activeEditor, useWriter } from '../../shared/editor/store';

import {
  addBookmark,
  bookmarkAtCursor,
  bookmarkList,
  deleteBookmark,
  goToBookmark,
  validBookmarkName,
} from './bookmark';
import styles from './LinkDialog.module.css';

/** Insert ▸ Links ▸ Bookmark: name a place to link and go to, or go to or delete one. */
export function BookmarkDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [name, setName] = useState(() => bookmarkAtCursor(editor.doc, editor.selection.from) ?? '');
  const [sort, setSort] = useState<'name' | 'location'>('name');
  const [hidden, setHidden] = useState(false);
  const list = bookmarkList(editor.doc, sort, hidden);
  const exists = list.some((entry) => entry.name === name);
  const canAdd = validBookmarkName(name) && editor.selection.$from.parent.inlineContent;

  const add = () => {
    if (!canAdd) return;
    onClose();
    run(addBookmark(name));
  };

  return (
    <Dialog
      title="Bookmark"
      width={340}
      onOk={add}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton primary disabled={!canAdd} onClick={add}>
            Add
          </DialogButton>
          <DialogButton disabled={!exists} onClick={() => run(deleteBookmark(name), false)}>
            Delete
          </DialogButton>
          <DialogButton disabled={!exists} onClick={() => run(goToBookmark(name), false)}>
            Go To
          </DialogButton>
          <DialogButton onClick={onClose}>Cancel</DialogButton>
        </>
      }
    >
      <ListPicker
        label="Bookmark name:"
        text={name}
        options={list.map((entry) => ({ value: entry.name, text: entry.name }))}
        onText={setName}
        autoFocus
      />
      <div className={styles.sortBy} role="radiogroup" aria-label="Sort by">
        <span>Sort by:</span>
        <Radio
          label="Name"
          name="bookmark-sort"
          checked={sort === 'name'}
          onChange={() => setSort('name')}
        />
        <Radio
          label="Location"
          name="bookmark-sort"
          checked={sort === 'location'}
          onChange={() => setSort('location')}
        />
      </div>
      <Check label="Hidden bookmarks" checked={hidden} onChange={setHidden} />
    </Dialog>
  );
}
