import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { ListPicker, Radio, Section } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { selectionPara } from '../../shared/editor/paragraph';
import { useWriterStore } from '../../shared/editor/store';
import {
  applyDraft,
  clearAll,
  clearStop,
  EMPTY_DRAFT,
  setStop,
  type TabsDraft,
} from '../../shared/editor/tabStops';
import { docAttrs } from '../../shared/model/document';
import type { TabAlign, TabLeader, TabStop } from '../../shared/model/types';
import {
  defaultUnit,
  formatLength,
  parseLength,
  PT_PER_CM,
  PT_PER_INCH,
} from '../../shared/model/units';

import styles from './TabsDialog.module.css';
import { applyTabs, TAB_ALIGNS, TAB_LEADERS } from './tabsModel';

/** Word's limits: stops from -22" to 22", default stops up to 22". */
const MAX_POS = 22 * PT_PER_INCH;

/** The selection's stops and default interval, read once as the dialog opens. */
function useCurrent() {
  const store = useWriterStore();
  return useState(() => {
    const { editor } = store.getState();
    return {
      stops: (selectionPara(editor).tabs ?? []).filter((stop) => !stop.clear),
      defaultTab: docAttrs(editor.doc).settings.defaultTab,
    };
  })[0];
}

/** Paragraph ▸ Tabs…: sets, changes and clears the selected paragraphs' tab stops. */
export function TabsDialog({ onClose }: { onClose: () => void }) {
  const store = useWriterStore();
  const current = useCurrent();
  const [unit] = useState(() => defaultUnit());
  const [draft, setDraft] = useState<TabsDraft>(EMPTY_DRAFT);
  const [defaultTab, setDefaultTab] = useState(current.defaultTab);
  const [text, setText] = useState(() =>
    current.stops[0] ? formatLength(current.stops[0].pos, unit) : '',
  );
  const [align, setAlign] = useState<TabAlign>(current.stops[0]?.align ?? 'left');
  const [leader, setLeader] = useState<TabLeader>(current.stops[0]?.leader ?? 'none');

  const shown = applyDraft(current.stops, draft);
  const format = (pt: number) => formatLength(pt, unit);
  const typed = parseLength(text, unit);
  const pos = typed !== null && Math.abs(typed) <= MAX_POS ? typed : null;
  const at = pos === null ? undefined : shown.find((stop) => Math.abs(stop.pos - pos) < 0.05);

  /** Picking a stop in the list shows how it is set. */
  const pick = (next: string) => {
    setText(next);
    const stop = shown.find((other) => format(other.pos) === next);
    if (stop) {
      setAlign(stop.align);
      setLeader(stop.leader);
    }
  };

  const withTyped = (from: TabsDraft) =>
    pos === null ? from : setStop(from, { pos, align, leader } satisfies TabStop);

  const set = () => {
    if (pos === null) return;
    setDraft(withTyped(draft));
    setText('');
  };

  const clear = () => {
    if (!at) return;
    const next = clearStop(draft, at.pos);
    setDraft(next);
    const rest = applyDraft(current.stops, next);
    pick(rest[0] ? format(rest[0].pos) : '');
  };

  // As in Word, a position typed but not Set is set by OK.
  const ok = () => {
    onClose();
    store.getState().run(applyTabs(withTyped(draft), defaultTab));
  };

  const clearing = draft.clearAll ? 'All' : draft.cleared.map(format).join(', ');

  return (
    <Dialog
      title="Tabs"
      width={440}
      onOk={ok}
      onCancel={onClose}
      extra={
        <>
          <DialogButton disabled={pos === null} onClick={set}>
            Set
          </DialogButton>
          <DialogButton disabled={!at} onClick={clear}>
            Clear
          </DialogButton>
          <DialogButton
            disabled={!shown.length && !draft.set.length}
            onClick={() => {
              setDraft(clearAll(shown));
              setText('');
            }}
          >
            Clear All
          </DialogButton>
        </>
      }
    >
      <div className={styles.page}>
        <div className={styles.top}>
          <ListPicker
            label="Tab stop position:"
            text={text}
            options={shown.map((stop) => ({ value: String(stop.pos), text: format(stop.pos) }))}
            onText={pick}
            autoFocus
          />
          <div className={styles.side}>
            <SpinField
              label="Default tab stops:"
              value={defaultTab}
              format={format}
              parse={(value) => parseLength(value, unit)}
              step={unit === 'in' ? PT_PER_INCH / 10 : PT_PER_CM / 10}
              min={1}
              max={MAX_POS}
              onChange={setDefaultTab}
            />
            <div className={styles.clearing}>
              <span>Tab stops to be cleared:</span>
              <output className={styles.cleared}>{clearing}</output>
            </div>
          </div>
        </div>
        <Section title="Alignment">
          <div className={`${styles.radios} ${styles.aligns}`}>
            {TAB_ALIGNS.map(([value, label]) => (
              <Radio
                key={value}
                label={label}
                name="tab-align"
                checked={align === value}
                onChange={() => setAlign(value)}
              />
            ))}
          </div>
        </Section>
        <Section title="Leader">
          <div className={`${styles.radios} ${styles.leaders}`}>
            {TAB_LEADERS.map(([value, label]) => (
              <Radio
                key={value}
                label={label}
                name="tab-leader"
                checked={leader === value}
                onChange={() => setLeader(value)}
              />
            ))}
          </div>
        </Section>
      </div>
    </Dialog>
  );
}
