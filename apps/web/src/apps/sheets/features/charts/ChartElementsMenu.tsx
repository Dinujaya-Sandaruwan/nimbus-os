import { ChevronRight } from 'lucide-react';
import { useState } from 'react';

import type { Chart } from '../../shared/model/charts';
import {
  chartElementsFor,
  ELEMENT_LABELS,
  hasElement,
  setElement,
  type ChartElement,
} from './editChart';
import { elementOptions } from './elementOptions';
import styles from './ChartMenus.module.css';

interface Props {
  chart: Chart;
  onChange: (chart: Chart) => void;
  /** Shows the chart as it would look, while the pointer is over a choice; null puts it back. */
  onPreview?: (chart: Chart | null) => void;
  /** More Options...: opens the Format pane at the element. */
  onMoreOptions?: (element: ChartElement) => void;
}

/**
 * The "+" fly-out beside a selected chart: a check box per element, and
 * an arrow by each opening its choices (which axis, where the legend
 * goes, which trendline), with More Options... for the Format pane.
 */
export function ChartElementsMenu({ chart, onChange, onPreview, onMoreOptions }: Props) {
  const [open, setOpen] = useState<ChartElement | null>(null);
  const preview = (next: Chart | null) => onPreview?.(next);

  return (
    <div className={styles.flyout} role="menu" aria-label="Chart Elements">
      <div className={styles.flyoutTitle}>Chart Elements</div>
      {chartElementsFor(chart).map((element) => {
        const on = hasElement(chart, element);
        return (
          <div
            key={element}
            className={styles.elementRow}
            data-open={open === element || undefined}
            onPointerEnter={() => {
              if (open !== element) setOpen(null);
              preview(setElement(chart, element, !on));
            }}
            onPointerLeave={() => preview(null)}
          >
            <label className={styles.elementCheck}>
              <input
                type="checkbox"
                role="menuitemcheckbox"
                aria-checked={on}
                checked={on}
                onChange={(event) => {
                  preview(null);
                  onChange(setElement(chart, element, event.target.checked));
                }}
              />
              {ELEMENT_LABELS[element]}
            </label>
            <button
              type="button"
              className={styles.elementArrow}
              aria-label={`${ELEMENT_LABELS[element]} options`}
              aria-expanded={open === element}
              onClick={() => setOpen(open === element ? null : element)}
            >
              <ChevronRight size={12} />
            </button>
            {open === element && (
              <div className={styles.submenu} role="menu" aria-label={ELEMENT_LABELS[element]}>
                {elementOptions(chart, element).map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={option.on}
                    className={styles.submenuItem}
                    onPointerEnter={() => preview(option.apply(chart))}
                    onPointerLeave={() => preview(null)}
                    onClick={() => {
                      preview(null);
                      onChange(option.apply(chart));
                    }}
                  >
                    <span className={styles.tick}>{option.on ? '✓' : ''}</span>
                    {option.label}
                  </button>
                ))}
                {onMoreOptions && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.submenuItem}
                    data-more
                    onClick={() => onMoreOptions(element)}
                  >
                    <span className={styles.tick} />
                    More Options...
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
