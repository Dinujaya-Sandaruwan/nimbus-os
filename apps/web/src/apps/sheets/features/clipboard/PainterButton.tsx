import { Paintbrush } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import type { PaneGeometry } from '../../shared/grid/contracts';
import { useSheetsStore } from '../../shared/store/store';

import styles from './Clipboard.module.css';
import { startPainter, stopPainter, usePainter } from './formatPainter';

/**
 * Home's Format Painter: a click paints the next cells selected, a
 * double-click keeps painting until Esc or another click on it. The two
 * clicks of a double-click turn it on and off, and the double-click then
 * turns it on for good.
 */
export function FormatPainterButton() {
  const store = useSheetsStore();
  const painter = usePainter(store);
  return (
    <span
      style={{ display: 'contents' }}
      onDoubleClick={() => {
        startPainter(store, true);
      }}
    >
      <RibbonButton
        label="Format Painter"
        icon={<Paintbrush size={14} />}
        pressed={painter !== null}
        tip="Copy the selection's look to other cells. Double-click to paint several places; Esc stops."
        onClick={() => {
          if (painter) stopPainter();
          else startPainter(store);
        }}
      />
    </span>
  );
}

/** The marching border round the cells whose look the painter holds. */
export function PainterAnts({ pane }: { pane: PaneGeometry }) {
  const painter = usePainter(useSheetsStore());
  if (painter?.sheetId !== pane.sheet.id) return null;
  return (
    <>
      {painter.ranges.map((range, index) => {
        const rect = pane.rect(range);
        if (rect.left > pane.width || rect.top > pane.height) return null;
        if (rect.left + rect.width < 0 || rect.top + rect.height < 0) return null;
        return (
          <div
            key={index}
            className={styles.ants}
            style={{
              left: rect.left - 1,
              top: rect.top - 1,
              width: rect.width + 2,
              height: rect.height + 2,
            }}
          />
        );
      })}
    </>
  );
}
