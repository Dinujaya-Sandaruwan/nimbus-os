/**
 * The Swatches panel: recently used colours above a saved palette.
 * Click sets the foreground, Alt- or ⌘-click the background; the
 * palette's own colours can be added, renamed and removed.
 */
import { Plus, RotateCcw } from 'lucide-react';
import { useState, type MouseEvent } from 'react';

import { toCss, toHex, type RGB } from '../../engine/color';
import { useSwatches } from '../../state/swatches';
import type { ToolApi } from '../../tools/types';
import { menuAt } from './panel-menu';
import styles from './Color.module.css';
import panel from './Panels.module.css';

function pick(api: ToolApi, color: RGB, event: MouseEvent): void {
  const background = event.altKey || event.metaKey || event.ctrlKey;
  api.store.getState().setColors(background ? { background: color } : { foreground: color });
  useSwatches.getState().used(color);
}

export function SwatchesPanel({ api }: { api: ToolApi }) {
  const swatches = useSwatches((s) => s.swatches);
  const recent = useSwatches((s) => s.recent);
  const [renaming, setRenaming] = useState<number | null>(null);
  const { add, remove, rename, reset } = useSwatches.getState();

  return (
    <div className={styles.swatchesPanel}>
      {recent.length > 0 && (
        <div className={styles.swatchGrid} role="group" aria-label="Recent colours">
          {recent.map((color) => (
            <button
              key={toHex(color)}
              type="button"
              className={styles.swatch}
              style={{ background: toCss(color) }}
              aria-label={toHex(color)}
              title={toHex(color)}
              onClick={(event) => pick(api, color, event)}
            />
          ))}
        </div>
      )}
      <div className={styles.swatchGrid} role="group" aria-label="Swatches">
        {swatches.map((swatch, index) => (
          <button
            key={`${index}-${toHex(swatch.color)}`}
            type="button"
            className={styles.swatch}
            style={{ background: toCss(swatch.color) }}
            aria-label={swatch.name}
            title={`${swatch.name} (Alt-click for the background)`}
            onClick={(event) => pick(api, swatch.color, event)}
            onContextMenu={(event) =>
              menuAt(event, [
                { label: 'Rename Swatch…', onSelect: () => setRenaming(index) },
                { label: 'Delete Swatch', danger: true, onSelect: () => remove(index) },
                { type: 'separator' },
                { label: 'Reset Swatches', onSelect: reset },
              ])
            }
          />
        ))}
      </div>
      {renaming !== null && (
        <input
          className={styles.swatchName}
          aria-label="Swatch name"
          defaultValue={swatches[renaming]?.name}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onBlur={(event) => {
            rename(renaming, event.currentTarget.value);
            setRenaming(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') setRenaming(null);
          }}
        />
      )}
      <div className={panel.panelFooter}>
        <button
          type="button"
          className={panel.iconButton}
          aria-label="Reset swatches"
          title="Reset swatches"
          onClick={reset}
        >
          <RotateCcw size={13} />
        </button>
        <button
          type="button"
          className={panel.iconButton}
          aria-label="New swatch from the foreground colour"
          title="New swatch from the foreground colour"
          onClick={() => add(api.store.getState().foreground)}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
