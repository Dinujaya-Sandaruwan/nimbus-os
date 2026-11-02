import { Fragment, useMemo, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Section } from '@/components/office/DialogFields';

import { useWriter } from '../../shared/editor/store';

import { lineBoxes } from './lines';
import styles from './WordCount.module.css';
import { countedPages, countedRanges, countLines, selectionCounts } from './wordCount';

/**
 * Review ▸ Word Count: how long the document is, or the selection, in
 * pages, words, characters, paragraphs and lines.
 */
export function WordCountDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter((state) => state.editor);
  const view = useWriter((state) => state.view);
  const [extras, setExtras] = useState(false);

  const rows = useMemo(() => {
    const counts = selectionCounts(editor, extras);
    const lines = view
      ? countLines(
          countedRanges(editor).flatMap(({ from, to }) => lineBoxes(view, from, to, extras)),
        )
      : 0;
    return [
      ['Pages', countedPages(editor)],
      ['Words', counts.words],
      ['Characters (no spaces)', counts.characters],
      ['Characters (with spaces)', counts.charactersWithSpaces],
      ['Paragraphs', counts.paragraphs],
      ['Lines', lines],
    ] as const;
  }, [editor, view, extras]);

  return (
    <Dialog
      title="Word Count"
      width={320}
      onOk={onClose}
      onCancel={onClose}
      buttons={
        <DialogButton primary onClick={onClose}>
          Close
        </DialogButton>
      }
    >
      <Section title="Statistics:">
        <dl className={styles.statistics}>
          {rows.map(([label, value]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value.toLocaleString()}</dd>
            </Fragment>
          ))}
        </dl>
      </Section>
      <Check
        label="Include textboxes, footnotes and endnotes"
        checked={extras}
        onChange={setExtras}
      />
    </Dialog>
  );
}
