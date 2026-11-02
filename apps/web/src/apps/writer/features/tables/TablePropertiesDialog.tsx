import { useState } from 'react';
import type { Command } from 'prosemirror-state';
import { selectedRect } from 'prosemirror-tables';

import { Dialog } from '@/components/office/Dialog';
import { Check, Section, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { activeEditor, activeView, useWriter } from '../../shared/editor/store';
import {
  defaultUnit,
  formatLength,
  LENGTH_STEP,
  parseLength,
  PX_PER_PT,
} from '../../shared/model/units';

import {
  cellAt,
  columnWidths,
  setCells,
  setColumnWidth,
  setRowHeight,
  setTableAttrs,
  tableAt,
} from './tableCommands';
import { drawnColumns } from './tableMeasure';
import styles from './TableTabs.module.css';

export const TABLE_PROPERTIES_DIALOG = 'table-properties';

/** Word's default cell padding: none above and below, 0.08 inch either side. */
const DEFAULT_MARGINS = { top: 0, bottom: 0, left: 5.4, right: 5.4 };
type Margins = typeof DEFAULT_MARGINS;

/** Table Layout ▸ Properties: what the ribbon's buttons don't reach, all together. */
export function TablePropertiesDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  const view = useWriter(activeView);
  const [unit] = useState(() => defaultUnit());
  const [initial] = useState(() => {
    const found = tableAt(editor);
    if (!found) return null;
    const rect = selectedRect(editor);
    const row = found.node.child(rect.top);
    const kept = columnWidths(rect, null)[rect.left];
    const drawn = view ? drawnColumns(view)[rect.left] : undefined;
    return {
      align: String(found.node.attrs.align),
      indent: Number(found.node.attrs.indent),
      margins: {
        ...DEFAULT_MARGINS,
        ...(found.node.attrs.cellMargins as Partial<Margins> | null),
      },
      rowHeight: (row.attrs.height as number | null) ?? 0,
      heightRule: String(row.attrs.heightRule),
      header: row.attrs.header === true,
      cantSplit: row.attrs.cantSplit === true,
      width: (kept ?? drawn ?? 0) / PX_PER_PT,
      valign: (cellAt(editor)?.attrs.valign as string | null) ?? 'top',
    };
  });
  const [form, setForm] = useState(initial);
  if (!form || !initial) return null;

  const length = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
    step: LENGTH_STEP[unit],
    min: 0,
    max: 22 * 72,
  };
  const margin = (side: keyof Margins, label: string) => (
    <SpinField
      label={label}
      value={form.margins[side]}
      {...length}
      onChange={(value) => setForm({ ...form, margins: { ...form.margins, [side]: value } })}
    />
  );

  const save = () => {
    const changes: Command[] = [
      setTableAttrs({
        align: form.align,
        indent: form.align === 'left' ? form.indent : 0,
        cellMargins:
          JSON.stringify(form.margins) === JSON.stringify(DEFAULT_MARGINS) ? null : form.margins,
      }),
      setCells({ valign: form.valign === 'top' ? null : form.valign }),
    ];
    if (form.rowHeight !== initial.rowHeight || form.heightRule !== initial.heightRule) {
      changes.push(
        setRowHeight(form.rowHeight || null, form.heightRule === 'exact' ? 'exact' : 'atLeast'),
      );
    }
    if (form.width !== initial.width && form.width > 0) changes.push(setColumnWidth(form.width));
    if (form.header !== initial.header || form.cantSplit !== initial.cantSplit) {
      changes.push((state, dispatch) => {
        const found = tableAt(state);
        if (!found) return false;
        if (dispatch) {
          const rect = selectedRect(state);
          const { tr } = state;
          let pos = rect.tableStart;
          found.node.forEach((row, _offset, index) => {
            const inSelection = index >= rect.top && index < rect.bottom;
            const header =
              form.header !== initial.header
                ? form.header && index < rect.bottom
                : row.attrs.header === true;
            tr.setNodeMarkup(pos, null, {
              ...row.attrs,
              header,
              cantSplit: inSelection ? form.cantSplit : row.attrs.cantSplit === true,
            });
            pos += row.nodeSize;
          });
          dispatch(tr);
        }
        return true;
      });
    }
    for (const change of changes) run(change);
    onClose();
  };

  return (
    <Dialog title="Table Properties" width={380} onCancel={onClose} onOk={save}>
      <div className={styles.properties}>
        <Section title="Table">
          <div className={styles.row}>
            <Select
              label="Alignment:"
              value={form.align}
              options={[
                ['left', 'Left'],
                ['center', 'Center'],
                ['right', 'Right'],
              ]}
              onChange={(align) => setForm({ ...form, align })}
            />
            <SpinField
              label="Indent from left:"
              value={form.indent}
              {...length}
              min={-72 * 4}
              disabled={form.align !== 'left'}
              onChange={(indent) => setForm({ ...form, indent })}
            />
          </div>
        </Section>
        <Section title="Row">
          <div className={styles.row}>
            <SpinField
              label="Height:"
              value={form.rowHeight}
              {...length}
              onChange={(rowHeight) => setForm({ ...form, rowHeight })}
            />
            <Select
              label="Row height is:"
              value={form.heightRule}
              options={[
                ['atLeast', 'At least'],
                ['exact', 'Exactly'],
              ]}
              onChange={(heightRule) => setForm({ ...form, heightRule })}
            />
          </div>
          <Check
            label="Allow row to break across pages"
            checked={!form.cantSplit}
            onChange={(checked) => setForm({ ...form, cantSplit: !checked })}
          />
          <Check
            label="Repeat as header row at the top of each page"
            checked={form.header}
            onChange={(header) => setForm({ ...form, header })}
          />
        </Section>
        <Section title="Column and cell">
          <div className={styles.row}>
            <SpinField
              label="Column width:"
              value={form.width}
              {...length}
              min={7}
              onChange={(width) => setForm({ ...form, width })}
            />
            <Select
              label="Vertical alignment:"
              value={form.valign}
              options={[
                ['top', 'Top'],
                ['center', 'Center'],
                ['bottom', 'Bottom'],
              ]}
              onChange={(valign) => setForm({ ...form, valign })}
            />
          </div>
        </Section>
        <Section title="Default cell margins">
          <div className={styles.margins}>
            {margin('top', 'Top:')}
            {margin('bottom', 'Bottom:')}
            {margin('left', 'Left:')}
            {margin('right', 'Right:')}
          </div>
        </Section>
      </div>
    </Dialog>
  );
}
