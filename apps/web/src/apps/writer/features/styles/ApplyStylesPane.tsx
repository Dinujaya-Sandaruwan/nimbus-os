import { Pilcrow } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { Check } from '@/components/office/DialogFields';
import { keyLabel } from '@/components/office/keys';
import { TaskPane } from '@/components/office/TaskPane';

import { activeEditor, openDialog, showPane, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { displayName } from '../../shared/model/resolve';

import { currentStyle } from './apply';
import styles from './ApplyStylesPane.module.css';
import { applyByName, completeName, nameableStyles, styleNamed } from './applyStyles';
import { STYLE_DIALOG } from './define';
import { owner } from './edit';
import { STYLES_PANE_KEY } from './keymap';
import { STYLES_PANE } from './pane';

/**
 * Word's Apply Styles: a box naming the selection's style, where typing a
 * style's name and pressing Enter applies it, and a new name makes one.
 */
export function ApplyStylesPane({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const shown = useWriter((state) => state.paneShown);
  const { styles: all } = docAttrs(editor.doc);
  const at = currentStyle(editor);
  const current = at ? owner(all, at) : undefined;
  const currentName = current ? displayName(current) : '';
  // What was typed stands until the selection's style changes under it.
  const [typed, setTyped] = useState<{ text: string; over: string } | null>(null);
  const [autoComplete, setAutoComplete] = useState(true);
  const text = typed?.over === currentName ? typed.text : currentName;
  const named = styleNamed(all, text);

  useEffect(() => {
    input.current?.select();
  }, [shown]);

  const apply = () => {
    if (!text.trim()) return;
    setTyped(null);
    run(applyByName(text));
  };

  return (
    <TaskPane title="Apply Styles" onClose={onClose}>
      <div className={styles.body}>
        <label className={styles.label} htmlFor={`${listId}-name`}>
          Style Name:
        </label>
        <input
          ref={input}
          id={`${listId}-name`}
          className={styles.name}
          list={listId}
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            const box = event.currentTarget;
            const inserted = (event.nativeEvent as InputEvent).inputType.startsWith('insert');
            const whole = autoComplete && inserted ? completeName(all, box.value) : null;
            if (whole && whole.length > box.value.length && box.selectionEnd === box.value.length) {
              // Word fills in the rest of the name, selected, for the next key to replace.
              const start = box.value.length;
              box.value = box.value + whole.slice(start);
              box.setSelectionRange(start, box.value.length);
            }
            setTyped({ text: box.value, over: currentName });
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            apply();
          }}
        />
        <datalist id={listId}>
          {nameableStyles(all).map((style) => (
            <option key={style.id} value={displayName(style)} />
          ))}
        </datalist>
        <div className={styles.buttons}>
          <button type="button" className={styles.button} disabled={!text.trim()} onClick={apply}>
            {named && named.id === current?.id ? 'Reapply' : 'Apply'}
          </button>
          <button
            type="button"
            className={styles.button}
            disabled={!named}
            onClick={() => named && run(openDialog(STYLE_DIALOG, named.id), false)}
          >
            Modify…
          </button>
          <button
            type="button"
            className={styles.icon}
            aria-label="Styles"
            title={`Styles (${keyLabel(STYLES_PANE_KEY)})`}
            onClick={() => run(showPane(STYLES_PANE), false)}
          >
            <Pilcrow size={14} />
          </button>
        </div>
        <Check label="AutoComplete style names" checked={autoComplete} onChange={setAutoComplete} />
      </div>
    </TaskPane>
  );
}
