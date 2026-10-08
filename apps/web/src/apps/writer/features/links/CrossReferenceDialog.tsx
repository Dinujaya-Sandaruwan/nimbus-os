import { useMemo, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fieldStyles from '@/components/office/Dialog.module.css';
import { Check, Field, Select } from '@/components/office/DialogFields';
import linkStyles from '@/components/office/LinkDialog.module.css';

import { activeEditor, useWriter } from '../../shared/editor/store';

import { bookmarkList } from './bookmark';
import { insertCrossReference, REF_SHOWS, type RefShows, type RefTarget } from './crossReference';
import { places } from './link';
import styles from './Bookmarks.module.css';

const KINDS: readonly (readonly [RefTarget['kind'], string])[] = [
  ['heading', 'Heading'],
  ['bookmark', 'Bookmark'],
];

/**
 * Insert ▸ Links ▸ Cross-reference: a heading's text or page, or where it
 * is, put in the text. It stays open to insert more, as Word's does.
 */
export function CrossReferenceDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [kind, setKind] = useState<RefTarget['kind']>('heading');
  const [shows, setShows] = useState<RefShows>('text');
  const [hyperlink, setHyperlink] = useState(true);
  const [aboveBelow, setAboveBelow] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [inserted, setInserted] = useState(false);
  const headings = useMemo(() => places(editor.doc).headings, [editor.doc]);
  const marks = useMemo(() => bookmarkList(editor.doc, 'name', false), [editor.doc]);

  const targets: { target: RefTarget; label: string; level: number }[] =
    kind === 'heading'
      ? headings.map((heading) => ({
          target: { kind, pos: heading.pos },
          label: heading.text,
          level: heading.level - 1,
        }))
      : marks.map((entry) => ({ target: { kind, name: entry.name }, label: entry.name, level: 0 }));
  const target = targets[chosen]?.target;

  const choose = (next: RefTarget['kind']) => {
    setKind(next);
    setChosen(0);
    if (!REF_SHOWS[next].some(([value]) => value === shows))
      setShows(REF_SHOWS[next][0]?.[0] ?? 'page');
  };

  const insert = () => {
    if (!target) return;
    if (run(insertCrossReference({ target, shows, hyperlink, aboveBelow }), false))
      setInserted(true);
  };

  return (
    <Dialog
      title="Cross-reference"
      width={420}
      onOk={insert}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton primary disabled={!target} onClick={insert}>
            Insert
          </DialogButton>
          <DialogButton onClick={onClose}>{inserted ? 'Close' : 'Cancel'}</DialogButton>
        </>
      }
    >
      <div className={styles.pair}>
        <Select
          label="Reference type:"
          value={kind}
          options={KINDS}
          onChange={(value) => choose(value as RefTarget['kind'])}
        />
        <Select
          label="Insert reference to:"
          value={shows}
          options={REF_SHOWS[kind]}
          onChange={(value) => setShows(value as RefShows)}
        />
      </div>
      <div className={styles.pair}>
        <Check label="Insert as hyperlink" checked={hyperlink} onChange={setHyperlink} />
        <Check
          label="Include above/below"
          checked={aboveBelow}
          disabled={shows !== 'page'}
          onChange={setAboveBelow}
        />
      </div>
      <Field label={kind === 'heading' ? 'For which heading:' : 'For which bookmark:'}>
        <div
          className={`${fieldStyles.pickerList} ${linkStyles.places}`}
          role="listbox"
          aria-label={kind === 'heading' ? 'For which heading' : 'For which bookmark'}
        >
          {targets.map((item, index) => (
            <div
              key={item.label + String(index)}
              role="option"
              aria-selected={index === chosen}
              className={fieldStyles.pickerOption}
              style={{ paddingLeft: 6 + item.level * 14 }}
              onClick={() => setChosen(index)}
              onDoubleClick={insert}
            >
              {item.label}
            </div>
          ))}
        </div>
      </Field>
    </Dialog>
  );
}
