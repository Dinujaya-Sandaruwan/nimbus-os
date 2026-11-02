import { FileText, Minus, Plus } from 'lucide-react';
import { useDeferredValue, useMemo, type ReactNode } from 'react';

import { docAttrs } from '../../shared/model/document';
import { countText } from '../../shared/editor/count';
import { useWriter, useWriterStore, type ViewMode } from '../../shared/editor/store';
import { sliderToZoom, stepZoom, zoomToSlider } from '../../shared/editor/zoom';

import styles from './StatusBar.module.css';

const SLIDER_STEPS = 1000;

const VIEWS: { mode: ViewMode; label: string; icon: ReactNode }[] = [
  { mode: 'print', label: 'Print Layout', icon: <FileText size={14} /> },
];

/** "English (United States)" for `en-US`, as Word names languages. */
function languageName(tag: string): string {
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'language', languageDisplay: 'standard' });
    return names.of(tag) ?? tag;
  } catch {
    return tag;
  }
}

function WordCount({ onOpen }: { onOpen?: () => void }) {
  const editor = useDeferredValue(useWriter((state) => state.editor));
  const label = useMemo(() => {
    const { doc, selection } = editor;
    const total = countText(doc).words;
    const noun = total === 1 ? 'word' : 'words';
    if (selection.empty) return `${total.toLocaleString()} ${noun}`;
    const selected = selection.ranges.reduce(
      (sum, { $from, $to }) => sum + countText(doc, $from.pos, $to.pos).words,
      0,
    );
    return `${selected.toLocaleString()} of ${total.toLocaleString()} ${noun}`;
  }, [editor]);
  if (!onOpen) return <span className={styles.item}>{label}</span>;
  return (
    <button
      type="button"
      className={styles.button}
      title="Word Count"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onOpen}
    >
      {label}
    </button>
  );
}

function Zoom({ onOpen }: { onOpen?: () => void }) {
  const store = useWriterStore();
  const zoom = useWriter((state) => state.zoom);
  const set = useWriter((state) => state.set);
  const step = (direction: 1 | -1) =>
    set({ zoom: stepZoom(store.getState().zoom, direction), zoomFit: null });
  const percent = Math.round(zoom * 100);
  return (
    <div className={styles.zoom}>
      <button
        type="button"
        className={styles.icon}
        aria-label="Zoom Out"
        title="Zoom Out"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => step(-1)}
      >
        <Minus size={12} />
      </button>
      <input
        type="range"
        className={styles.slider}
        aria-label="Zoom"
        aria-valuetext={`${percent}%`}
        min={0}
        max={SLIDER_STEPS}
        value={Math.round(zoomToSlider(zoom) * SLIDER_STEPS)}
        onChange={(event) =>
          set({ zoom: sliderToZoom(Number(event.target.value) / SLIDER_STEPS), zoomFit: null })
        }
      />
      <button
        type="button"
        className={styles.icon}
        aria-label="Zoom In"
        title="Zoom In"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => step(1)}
      >
        <Plus size={12} />
      </button>
      {onOpen ? (
        <button
          type="button"
          className={`${styles.button} ${styles.percent}`}
          title="Zoom level"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onOpen}
        >
          {percent}%
        </button>
      ) : (
        <span className={styles.percent} title="Zoom level">
          {percent}%
        </span>
      )}
    </div>
  );
}

/**
 * Word's status bar: where the cursor is, how long the document is and its
 * language on the left; the views and the zoom slider on the right.
 * Clicking the word count or the zoom level calls `onWordCount` or `onZoom`,
 * for the app to open the dialog.
 */
export function StatusBar({
  onWordCount,
  onZoom,
}: {
  onWordCount?: () => void;
  onZoom?: () => void;
}) {
  const pageCount = useWriter((state) => state.pageCount);
  const currentPage = useWriter((state) => state.currentPage);
  const lang = useWriter((state) => docAttrs(state.editor.doc).settings.lang);
  const mode = useWriter((state) => state.mode);
  const set = useWriter((state) => state.set);

  return (
    <footer className={styles.bar} aria-label="Status Bar">
      <div className={styles.side}>
        <span className={styles.item}>
          Page {currentPage} of {pageCount}
        </span>
        <WordCount onOpen={onWordCount} />
        <span className={styles.item}>{languageName(lang)}</span>
      </div>
      <div className={styles.side}>
        <div className={styles.views} role="group" aria-label="Views">
          {VIEWS.map((view) => (
            <button
              key={view.mode}
              type="button"
              className={styles.icon}
              aria-label={view.label}
              aria-pressed={mode === view.mode}
              title={view.label}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => set({ mode: view.mode })}
            >
              {view.icon}
            </button>
          ))}
        </div>
        <Zoom onOpen={onZoom} />
      </div>
    </footer>
  );
}
