/** The Info panel: what is selected, and where the playhead is. */
import { getSequence } from '../../shared/model/lookup';
import { sequenceView, useMontage } from '../../shared/store/store';
import { formatTimecode } from '../../shared/time';
import { describeSelection } from './describe';
import styles from './Info.module.css';

export function InfoPanel() {
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const section = useMontage((s) =>
    describeSelection(
      s.project,
      getSequence(s.project, s.activeSequenceId),
      s.selectedClips,
      s.selectedItems,
    ),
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
        <div className={styles.footer}>
          <div className={styles.row}>
            <dt>{sequence.name}</dt>
            <dd>{formatTimecode(playhead, sequence.rate)}</dd>
          </div>
        </div>
      )}
    </div>
  );
}
