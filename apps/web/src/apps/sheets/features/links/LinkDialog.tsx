import { AtSign, FileSpreadsheet, Globe } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fieldStyles from '@/components/office/Dialog.module.css';
import { Field } from '@/components/office/DialogFields';
import { LinkModes, ScreenTipDialog } from '@/components/office/LinkDialogParts';
import styles from '@/components/office/LinkDialog.module.css';
import { mailto, normalizeAddress, parseMailto } from '@/components/office/linkAddress';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';

import { formatA1, parseA1, parseSheetA1, sheetPrefix } from '../../shared/model/address';
import { activeSheetOf, useSheetsStore } from '../../shared/store/store';

import { activeLink, removeHyperlinks, setHyperlink, shownText } from './links';

type Mode = 'web' | 'place' | 'mail';

const MODES: readonly (readonly [Mode, string, ReactNode])[] = [
  ['web', 'Existing File or Web Page', <Globe key="web" size={22} />],
  ['place', 'Place in This Document', <FileSpreadsheet key="place" size={22} />],
  ['mail', 'E-mail Address', <AtSign key="mail" size={22} />],
];

/** Shown for Text to display when the active cell's text comes from a formula. */
const FROM_FORMULA = '<<Selection in Document>>';

/** A place as Place in This Document lists it: a sheet, keyed `s:`, or a name, `n:`. */
interface Place {
  key: string;
  ref: string;
}

/** Reads a link's place into the list's choice and the cell reference box. */
function placeOf(location: string | undefined, firstSheet: string): Place {
  if (!location) return { key: `s:${firstSheet}`, ref: 'A1' };
  const parsed = parseSheetA1(location);
  if (parsed?.sheet !== undefined) return { key: `s:${parsed.sheet}`, ref: formatA1(parsed.ref) };
  return { key: `n:${location}`, ref: '' };
}

/**
 * Insert > Link (Ctrl+K): links the selected cells to a web page or file,
 * a place in the workbook, or an e-mail address; Edit Hyperlink with
 * Remove Link when the active cell has a link.
 */
export function LinkDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const window = useWindow();
  const id = useId();
  const [initial] = useState(() => {
    const state = store.getState();
    const sheet = activeSheetOf(state);
    const { workbook } = state.engine;
    const { row, col } = state.selection.active;
    const link = activeLink(state);
    const formula = sheet.cells.get(row)?.get(col)?.formula !== undefined;
    const mail = link?.address?.toLowerCase().startsWith('mailto:')
      ? parseMailto(link.address)
      : null;
    const mode: Mode = link?.location && !link.address ? 'place' : mail ? 'mail' : 'web';
    return {
      link,
      formula,
      text: formula ? FROM_FORMULA : shownText(workbook, sheet, row, col),
      mode,
      mail,
      place: placeOf(link?.location, sheet.name),
      sheets: workbook.sheets.filter((each) => each.visibility === 'visible').map((s) => s.name),
      names: workbook.names
        .filter((name) => !name.hidden && (name.scope === undefined || name.scope === sheet.id))
        .map((name) => name.name)
        .sort((a, b) => a.localeCompare(b)),
    };
  });
  const { link } = initial;
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [text, setText] = useState(initial.text);
  // An empty Text to display follows the address typed, as Excel's does.
  const [follow, setFollow] = useState(!initial.formula && !initial.text);
  const [address, setAddress] = useState(initial.mail ? '' : (link?.address ?? ''));
  const [place, setPlace] = useState(initial.place);
  const [email, setEmail] = useState(initial.mail?.address ?? '');
  const [subject, setSubject] = useState(initial.mail?.subject ?? '');
  const [tooltip, setTooltip] = useState(link?.tooltip ?? '');
  const [tipOpen, setTipOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const shown = (value: string) => {
    if (follow) setText(value);
  };

  const browse = async () => {
    const path = await showOpenDialog({
      windowId: window.id,
      title: 'Link to File',
      acceptLabel: 'OK',
    });
    if (path) {
      setAddress(path);
      shown(path);
    }
  };

  /** The place chosen, as a link keeps it: `Sheet2!B3`, or a defined name. */
  const location = (): string | null => {
    if (place.key.startsWith('n:')) return place.key.slice(2);
    const ref = parseA1(place.ref.trim() || 'A1');
    return ref ? sheetPrefix(place.key.slice(2)) + formatA1(ref) : null;
  };

  const ok = () => {
    const shownText = initial.formula ? '' : text;
    if (mode === 'place') {
      const to = location();
      if (!to) {
        setProblem('The cell reference is not valid.');
        return;
      }
      setHyperlink(store, { text: shownText || to, location: to, tooltip: tooltip.trim() });
    } else {
      const to = mode === 'mail' ? (email.trim() ? mailto(email, subject) : '') : address;
      const normal = normalizeAddress(to);
      if (normal)
        setHyperlink(store, {
          text: shownText || normal,
          address: normal,
          tooltip: tooltip.trim(),
        });
      else if (link) removeHyperlinks(store, false);
    }
    onClose();
  };

  const input = (label: string, value: string, onChange: (value: string) => void) => (
    <Field label={label} htmlFor={`${id}-${label}`}>
      <input
        id={`${id}-${label}`}
        className={fieldStyles.input}
        value={value}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );

  const option = (key: string, label: string) => (
    <div
      key={key}
      role="option"
      aria-selected={place.key === key}
      className={fieldStyles.pickerOption}
      style={{ paddingLeft: 20 }}
      onClick={() => setPlace({ ...place, key })}
      onDoubleClick={() => setPlace({ ...place, key })}
    >
      {label}
    </div>
  );

  return (
    <>
      <Dialog
        title={link ? 'Edit Hyperlink' : 'Insert Hyperlink'}
        width={560}
        onOk={ok}
        onCancel={onClose}
        extra={
          link && (
            <DialogButton
              onClick={() => {
                removeHyperlinks(store, false);
                onClose();
              }}
            >
              Remove Link
            </DialogButton>
          )
        }
      >
        <div className={styles.layout}>
          <LinkModes modes={MODES} mode={mode} onChange={setMode} />
          <div className={styles.main}>
            <div className={styles.inputRow}>
              <Field label="Text to display:" htmlFor={`${id}-text`} style={{ flex: 1 }}>
                <input
                  id={`${id}-text`}
                  className={fieldStyles.input}
                  value={text}
                  disabled={initial.formula}
                  data-autofocus={!initial.formula || undefined}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => {
                    setText(event.target.value);
                    setFollow(false);
                  }}
                />
              </Field>
              <DialogButton onClick={() => setTipOpen(true)}>ScreenTip…</DialogButton>
            </div>
            {mode === 'web' && (
              <div className={styles.inputRow}>
                <Field label="Address:" htmlFor={`${id}-address`} style={{ flex: 1 }}>
                  <input
                    id={`${id}-address`}
                    className={fieldStyles.input}
                    value={address}
                    spellCheck={false}
                    onChange={(event) => {
                      setAddress(event.target.value);
                      shown(event.target.value);
                    }}
                  />
                </Field>
                <DialogButton onClick={() => void browse()}>Browse for File…</DialogButton>
              </div>
            )}
            {mode === 'place' && (
              <>
                {input('Type the cell reference:', place.ref, (ref) => {
                  setPlace({
                    ref,
                    key: place.key.startsWith('s:') ? place.key : `s:${initial.sheets[0] ?? ''}`,
                  });
                  setProblem(null);
                })}
                <Field label="Or select a place in this document:">
                  <div
                    className={`${fieldStyles.pickerList} ${styles.places}`}
                    role="listbox"
                    aria-label="Or select a place in this document"
                  >
                    <div className={styles.group}>Cell Reference</div>
                    {initial.sheets.map((name) => option(`s:${name}`, name))}
                    <div className={styles.group}>Defined Names</div>
                    {initial.names.map((name) => option(`n:${name}`, name))}
                  </div>
                </Field>
              </>
            )}
            {mode === 'mail' && (
              <>
                {input('E-mail address:', email, (value) => {
                  setEmail(value);
                  shown(value.trim() ? mailto(value, '') : '');
                })}
                {input('Subject:', subject, setSubject)}
              </>
            )}
            {problem && (
              <p className={fieldStyles.note} role="alert">
                {problem}
              </p>
            )}
          </div>
        </div>
      </Dialog>
      {tipOpen && (
        <ScreenTipDialog title={tooltip} onDone={setTooltip} onClose={() => setTipOpen(false)} />
      )}
    </>
  );
}
