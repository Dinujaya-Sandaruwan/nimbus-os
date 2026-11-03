/** How a PDF's pages show: layout, page colours, rotation and theme. */
import { BookOpen, FileText, Moon, RectangleVertical, RotateCcw, RotateCw, Rows3, Sun } from 'lucide-react';

import panels from '../../shared/panels.module.css';
import { usePrefs, type PdfMode } from '../../shared/prefs';
import { ThemeRow } from '../../shared/reader/popovers';
import { IconButton, Segmented } from '../../shared/ui';

import styles from './pdf.module.css';

export function ViewPopover({
  rotation,
  onRotate,
}: {
  rotation: number;
  onRotate: (step: 90 | -90) => void;
}) {
  const mode = usePrefs((prefs) => prefs.pdfMode);
  const dark = usePrefs((prefs) => prefs.pdfDark);
  const set = usePrefs((prefs) => prefs.set);
  return (
    <div
      className={`${panels.popover} ${panels.appearance}`}
      role="dialog"
      aria-label="View"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') event.stopPropagation();
      }}
    >
      <div className={panels.groupLabel}>Theme</div>
      <ThemeRow />
      <div className={panels.groupLabel}>Layout</div>
      <Segmented<PdfMode>
        label="Layout"
        value={mode}
        onChange={(pdfMode) => {
          set({ pdfMode });
        }}
        options={[
          { value: 'continuous', label: <Rows3 size={15} />, title: 'Continuous scroll' },
          { value: 'single', label: <RectangleVertical size={15} />, title: 'Single page' },
          { value: 'two', label: <BookOpen size={15} />, title: 'Two pages' },
        ]}
      />
      <div className={panels.groupLabel}>Page colours</div>
      <Segmented<'original' | 'dark'>
        label="Page colours"
        value={dark ? 'dark' : 'original'}
        onChange={(value) => {
          set({ pdfDark: value === 'dark' });
        }}
        options={[
          { value: 'original', label: <span className={styles.segmentLabel}><Sun size={14} />Original</span> },
          { value: 'dark', label: <span className={styles.segmentLabel}><Moon size={14} />Dark</span> },
        ]}
      />
      <div className={panels.groupLabel}>Rotation</div>
      <div className={styles.rotateRow}>
        <IconButton
          label="Rotate left"
          onClick={() => {
            onRotate(-90);
          }}
        >
          <RotateCcw size={15} />
        </IconButton>
        <span className={styles.rotateValue}>
          <FileText size={14} style={{ transform: `rotate(${String(rotation)}deg)` }} />
          {rotation}°
        </span>
        <IconButton
          label="Rotate right"
          onClick={() => {
            onRotate(90);
          }}
        >
          <RotateCw size={15} />
        </IconButton>
      </div>
    </div>
  );
}
