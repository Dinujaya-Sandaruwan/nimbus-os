/**
 * The Timeline with no sequence open. Dropping project items here makes a
 * sequence that matches the first one, with all of them on it.
 */
import { Film } from 'lucide-react';
import { useState } from 'react';

import { carriesItems, draggedItems, draggedOnly } from '../../shared/dnd';
import { sequenceFromClip } from '../../shared/edit/new-sequence';
import { putSequence } from '../../shared/edit/sequence';
import { getSource, sequenceDuration } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { dropItems, dropPatch, keepOnly } from './drop';
import styles from './Timeline.module.css';

export function EmptyTimeline() {
  const store = useMontageStore();
  const [over, setOver] = useState(false);

  const onDrop = (event: React.DragEvent) => {
    setOver(false);
    if (!carriesItems(event.dataTransfer)) return;
    event.preventDefault();
    const state = store.getState();
    const [first, ...rest] = draggedItems(event.dataTransfer)
      .map((id) => getSource(state.project, id))
      .filter((item) => item !== null);
    if (!first) return;
    const only = draggedOnly(event.dataTransfer);
    const made = sequenceFromClip(state.project, first, only);
    let { project } = made;
    let sequence = made.sequence;
    if (rest.length) {
      const end = sequenceDuration(sequence);
      sequence = dropItems(
        project,
        sequence,
        rest,
        end,
        keepOnly(dropPatch(sequence, 'video', 0), only),
        'overwrite',
      ).sequence;
      project = putSequence(project, sequence);
    }
    state.commit('New Sequence', project);
    state.openSequence(sequence.id);
  };

  return (
    <div
      className={styles.empty}
      data-drop={over || undefined}
      onDragOver={(event) => {
        if (!carriesItems(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={onDrop}
    >
      <Film size={28} strokeWidth={1.25} />
      <div>Drop media here to create a sequence.</div>
    </div>
  );
}
