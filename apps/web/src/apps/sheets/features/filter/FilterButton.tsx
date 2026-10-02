import type { MouseEvent } from 'react';

import type { FilterButtonState } from './buttonState';
import styles from './FilterButton.module.css';

/** The glyph: an arrow, a funnel once filtered, with a small sort arrow beside when sorted. */
function Glyph({ state }: { state: FilterButtonState }) {
  const sortArrow =
    state.sort === 'ascending' ? 'M10 9.5 12 6.5 14 9.5M12 7v6' : 'M10 9.5 12 12.5 14 9.5M12 6v6';
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      {state.filtered ? (
        <path d={state.sort ? 'M1 4h8L6 7.5V12L4 11V7.5Z' : 'M3 4h10L9 8.5V13l-2-1V8.5Z'} />
      ) : (
        <path d={state.sort ? 'M2 6h6L5 10Z' : 'M4 6h8l-4 5Z'} />
      )}
      {state.sort && <path d={sortArrow} fill="none" stroke="currentColor" strokeWidth="1.2" />}
    </svg>
  );
}

/**
 * A filter button on a header cell. Its tooltip says how the column is
 * filtered and sorted; `onOpen` gets the button, for the drop-down to
 * open under.
 */
export function FilterButton({
  state,
  open,
  onOpen,
}: {
  state: FilterButtonState;
  open: boolean;
  onOpen: (button: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      className={styles.button}
      title={state.tooltip}
      aria-label={state.tooltip}
      aria-haspopup="menu"
      aria-expanded={open}
      data-active={state.filtered || state.sort ? true : undefined}
      data-filtered={state.filtered || undefined}
      data-sort={state.sort}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        onOpen(event.currentTarget);
      }}
    >
      <Glyph state={state} />
    </button>
  );
}
