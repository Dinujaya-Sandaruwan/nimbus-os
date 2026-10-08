import { Anchor, Globe, Mail } from 'lucide-react';
import type { EditorState } from 'prosemirror-state';
import { useId, useMemo, useState, type ReactNode } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fieldStyles from '@/components/office/Dialog.module.css';
import { Field } from '@/components/office/DialogFields';
import { mailto, normalizeAddress, parseMailto } from '@/components/office/linkAddress';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';

import { bookmarks } from '../../shared/editor/bookmarks';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { schema } from '../../shared/model/schema';

import {
  linkAt,
  places,
  removeLink,
  setLink,
  TOP_ANCHOR,
  type LinkInput,
  type LinkRun,
} from './link';
import styles from './LinkDialog.module.css';

type Mode = 'web' | 'place' | 'mail';

const MODES: readonly (readonly [Mode, string, ReactNode])[] = [
  ['web', 'Existing File or Web Page', <Globe key="web" size={22} />],
  ['place', 'Place in This Document', <Anchor key="place" size={22} />],
  ['mail', 'E-mail Address', <Mail key="mail" size={22} />],
];

/** Shown for Text to display when the selection is more than a run of text. */
const WHOLE_SELECTION = '<<Selection in Document>>';

/** The selection's text, or null when it spans paragraphs or holds more than text. */
function selectedText(state: EditorState): string | null {
  const { $from, $to, from, to } = state.selection;
  if (!$from.sameParent($to) || !$from.parent.inlineContent) return null;
  const inline = $from.parent.content.cut($from.parentOffset, $to.parentOffset).content;
  const plain = inline.every((node) => node.isText || node.type === schema.nodes.bookmark);
  return plain ? state.doc.textBetween(from, to, '', '') : null;
}

/** The place a link goes, as the list keys it: the top, a heading or a bookmark. */
function placeOf(state: EditorState, link: LinkRun | null): string {
  const anchor = link?.anchor;
  if (!anchor) return '';
  if (anchor === TOP_ANCHOR) return 'top';
  const pos = bookmarks(state.doc).get(anchor);
  if (anchor.startsWith('_') && pos !== undefined) return `h:${state.doc.resolve(pos).before()}`;
  return `b:${anchor}`;
}

/** Insert ▸ Link (Ctrl+K): link the selection to a web page, a file, a place or an address. */
export function LinkDialog({ onClose }: { onClose: () => void }) {
  const window = useWindow();
  const id = useId();
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [initial] = useState(
    (): {
      link: LinkRun | null;
      text: string | null;
      mode: Mode;
      mail: { address: string; subject: string } | null;
    } => {
      const link = linkAt(editor);
      const mail = link?.href.toLowerCase().startsWith('mailto:') ? parseMailto(link.href) : null;
      return {
        link,
        text: link ? link.text : selectedText(editor),
        mode: link?.anchor ? 'place' : mail ? 'mail' : 'web',
        mail,
      };
    },
  );
  const { link } = initial;
  const whole = initial.text === null;
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [text, setText] = useState(initial.text ?? WHOLE_SELECTION);
  // An empty Text to display follows the address typed, as Word's does.
  const [follow, setFollow] = useState(!whole && !initial.text);
  const [address, setAddress] = useState(link && !initial.mail && !link.anchor ? link.href : '');
  const [place, setPlace] = useState(() => placeOf(editor, link));
  const [email, setEmail] = useState(initial.mail?.address ?? '');
  const [subject, setSubject] = useState(initial.mail?.subject ?? '');
  const [title, setTitle] = useState(link?.title ?? '');
  const [tipOpen, setTipOpen] = useState(false);
  const found = useMemo(() => places(editor.doc), [editor.doc]);

  const typeText = (value: string) => {
    setText(value);
    setFollow(false);
  };
  const typeAddress = (value: string) => {
    setAddress(value);
    if (follow) setText(value);
  };

  const browse = async () => {
    const path = await showOpenDialog({
      windowId: window.id,
      title: 'Link to File',
      acceptLabel: 'OK',
    });
    if (path) typeAddress(path);
  };

  const target = (chosen: string): Omit<LinkInput, 'text' | 'title'> | null => {
    if (mode === 'web') {
      const href = normalizeAddress(address);
      return href ? { href, anchor: null } : null;
    }
    if (mode === 'mail')
      return email.trim() ? { href: mailto(email, subject), anchor: null } : null;
    if (chosen === 'top') return { href: '', anchor: TOP_ANCHOR };
    if (chosen.startsWith('h:'))
      return { href: '', anchor: null, heading: Number(chosen.slice(2)) };
    if (chosen.startsWith('b:')) return { href: '', anchor: chosen.slice(2) };
    return null;
  };

  const ok = (chosen = place) => {
    const to = target(chosen);
    onClose();
    if (to) run(setLink({ ...to, text: whole ? null : text, title: title.trim() || null }));
    else if (link) run(removeLink);
  };

  const input = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    extra?: ReactNode,
  ) => (
    <Field label={label} htmlFor={`${id}-${label}`}>
      <div className={styles.inputRow}>
        <input
          id={`${id}-${label}`}
          className={fieldStyles.input}
          value={value}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
        {extra}
      </div>
    </Field>
  );

  const option = (key: string, label: string, level = 0) => (
    <div
      key={key}
      role="option"
      aria-selected={place === key}
      className={fieldStyles.pickerOption}
      style={{ paddingLeft: 6 + level * 14 }}
      onClick={() => setPlace(key)}
      onDoubleClick={() => ok(key)}
    >
      {label}
    </div>
  );

  return (
    <>
      <Dialog
        title={link ? 'Edit Hyperlink' : 'Insert Hyperlink'}
        width={560}
        onOk={() => ok()}
        onCancel={onClose}
        extra={
          link && (
            <DialogButton
              onClick={() => {
                onClose();
                run(removeLink);
              }}
            >
              Remove Link
            </DialogButton>
          )
        }
      >
        <div className={styles.layout}>
          <div className={styles.modes} role="tablist" aria-label="Link to">
            <div className={fieldStyles.fieldLabel}>Link to:</div>
            {MODES.map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                role="tab"
                className={styles.mode}
                aria-selected={mode === value}
                onClick={() => setMode(value)}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
          <div className={styles.main}>
            <div className={styles.inputRow}>
              <Field label="Text to display:" htmlFor={`${id}-text`} style={{ flex: 1 }}>
                <input
                  id={`${id}-text`}
                  className={fieldStyles.input}
                  value={text}
                  disabled={whole}
                  data-autofocus={!whole || undefined}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => typeText(event.target.value)}
                />
              </Field>
              <DialogButton onClick={() => setTipOpen(true)}>ScreenTip…</DialogButton>
            </div>
            {mode === 'web' &&
              input(
                'Address:',
                address,
                typeAddress,
                <DialogButton onClick={() => void browse()}>Browse for File…</DialogButton>,
              )}
            {mode === 'place' && (
              <Field label="Select a place in this document:">
                <div
                  className={`${fieldStyles.pickerList} ${styles.places}`}
                  role="listbox"
                  aria-label="Select a place in this document"
                >
                  {option('top', 'Top of the Document')}
                  <div className={styles.group}>Headings</div>
                  {found.headings.map((heading) =>
                    option(`h:${heading.pos}`, heading.text, heading.level),
                  )}
                  <div className={styles.group}>Bookmarks</div>
                  {found.bookmarks.map((name) => option(`b:${name}`, name, 1))}
                </div>
              </Field>
            )}
            {mode === 'mail' && (
              <>
                {input('E-mail address:', email, (value) => {
                  setEmail(value);
                  if (follow) setText(value.trim() ? mailto(value, '') : '');
                })}
                {input('Subject:', subject, setSubject)}
              </>
            )}
          </div>
        </div>
      </Dialog>
      {tipOpen && (
        <ScreenTipDialog title={title} onDone={setTitle} onClose={() => setTipOpen(false)} />
      )}
    </>
  );
}

/** ScreenTip…: the text shown when the pointer rests on the link. */
function ScreenTipDialog({
  title,
  onDone,
  onClose,
}: {
  title: string;
  onDone: (title: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [value, setValue] = useState(title);
  return (
    <Dialog
      title="Set Hyperlink ScreenTip"
      width={340}
      onOk={() => {
        onDone(value);
        onClose();
      }}
      onCancel={onClose}
    >
      <Field label="ScreenTip text:" htmlFor={id}>
        <input
          id={id}
          className={fieldStyles.input}
          value={value}
          data-autofocus
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
    </Dialog>
  );
}
