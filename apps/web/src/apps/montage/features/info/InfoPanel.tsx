/** The Info panel: what is selected, and where the playhead is. */
import { useMemo } from 'react';

import { getSequence } from '../../shared/model/lookup';
import { sequenceView, useMontage } from '../../shared/store/store';
import { formatTimecode } from '../../shared/time';
import { describeSelection } from './describe';
import styles from './Info.module.css';

export function InfoPanel() {
  const project = useMontage((s) => s.project);
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const selectedClips = useMontage((s) => s.selectedClips);
  const selectedItems = useMontage((s) => s.selectedItems);
  // Worked out here, not in a selector: a new object on every read would re-render for ever.
  const section = useMemo(
    () => describeSelection(project, sequence, selectedClips, selectedItems),
    [project, sequence, selectedClips, selectedItems],
  );
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);

  return (
    <div className={styles.info} role="group" aria-label="Info">
      {section ? (
        <>
          <div className={styles.title} title={section.title}>
            {section.title}
          </div>
          <dl className={styles.rows}>
            {section.rows.map(({ label, value }) => (
              <div key={label} className={styles.row}>
                <dt>{label}</dt>
                <dd title={value}>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <div className={styles.empty}>Select a clip or an item to see its details.</div>
      )}
      {sequence && (
        <dl className={styles.footer}>
          <div className={styles.row}>
            <dt>{sequence.name}</dt>
            <dd>{formatTimecode(playhead, sequence.rate)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
