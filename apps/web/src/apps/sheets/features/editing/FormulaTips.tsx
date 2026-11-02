import { Fragment } from 'react';

import { argumentShown, signatureOf } from '../../shared/engine/signatures';
import { updateEdit } from '../../shared/store/editing';
import { acceptCompletion, argumentAt, shownCompletion } from '../../shared/store/formulaHelp';
import type { EditState } from '../../shared/store/edit';
import { useSheetsStore } from '../../shared/store/store';

import styles from './Editing.module.css';

/**
 * What Excel shows under a formula being typed: Formula AutoComplete's
 * list of functions the name could be, with what the picked one does,
 * or else the tip naming the arguments of the function the caret is in,
 * the current one bold.
 */
export function FormulaTips({ edit, left, top }: { edit: EditState; left: number; top: number }) {
  const store = useSheetsStore();
  const completion = shownCompletion(edit);
  if (completion) {
    const picked = completion.names[completion.pick];
    const about = picked ? signatureOf(picked)?.description : undefined;
    return (
      <div className={styles.tips} style={{ left, top }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
          <ul className={styles.list} role="listbox" aria-label="Functions">
            {completion.names.map((name, index) => (
              <li
                key={name}
                role="option"
                className={styles.item}
                aria-selected={index === completion.pick}
                ref={(item) => {
                  // jsdom has no scrollIntoView.
                  if (item && index === completion.pick && 'scrollIntoView' in item)
                    item.scrollIntoView({ block: 'nearest' });
                }}
                onPointerDown={(event) => {
                  // Keeps the editor's caret and focus.
                  event.preventDefault();
                }}
                onClick={() => updateEdit(store, { pick: index })}
                onDoubleClick={() => acceptCompletion(store, name)}
              >
                <span className={styles.fx}>fx</span>
                {name}
              </li>
            ))}
          </ul>
          {about && <div className={styles.description}>{about}</div>}
        </div>
      </div>
    );
  }
  const call = edit.selStart === edit.selEnd ? argumentAt(edit.text, edit.selStart) : null;
  const signature = call && signatureOf(call.name, call.index);
  if (!call || !signature) return null;
  const current = argumentShown(signature, call.index);
  return (
    <div className={styles.tips} style={{ left, top }}>
      <div className={styles.tip} role="tooltip" data-argument-tip="">
        {signature.name}(
        {signature.args.map((arg, index) => (
          <Fragment key={`${arg}-${String(index)}`}>
            {index > 0 && ', '}
            {index === current ? <strong>{arg}</strong> : arg}
          </Fragment>
        ))}
        )
      </div>
    </div>
  );
}
