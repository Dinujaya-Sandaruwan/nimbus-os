/** The Program monitor: the active sequence, as the Timeline plays it. */
import { ArrowUpFromLine, ArrowUpToLine } from 'lucide-react';

import { liftOrExtract } from '../../shared/commands/sequence';
import { getSequence } from '../../shared/model/lookup';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { Monitor, MonitorButton } from './Monitor';

export function ProgramMonitor() {
  const store = useMontageStore();
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const marked = sequence !== null && (sequence.inPoint !== null || sequence.outPoint !== null);
  return (
    <Monitor
      monitor="program"
      sequence={sequence}
      empty="Open a sequence to see it here."
      edits={
        <>
          <MonitorButton
            label="Lift (;)"
            disabled={!marked}
            onClick={() => {
              liftOrExtract(store, 'lift');
            }}
          >
            <ArrowUpFromLine size={14} />
          </MonitorButton>
          <MonitorButton
            label="Extract (')"
            disabled={!marked}
            onClick={() => {
              liftOrExtract(store, 'extract');
            }}
          >
            <ArrowUpToLine size={14} />
          </MonitorButton>
        </>
      }
    />
  );
}
