import type { Command, Transaction } from 'prosemirror-state';

/**
 * Runs commands one after another as a single transaction, each seeing
 * the document the ones before it left, so a dialog's OK is one undo step.
 * True when any of them changed something.
 */
export function chain(...commands: Command[]): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    let current = state;
    const collect = (next: Transaction) => {
      for (const step of next.steps) tr.step(step);
      if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
      current = current.apply(next);
    };
    for (const command of commands) command(current, collect);
    const done = tr.docChanged || tr.storedMarksSet;
    if (done) dispatch?.(tr.scrollIntoView());
    return done;
  };
}
