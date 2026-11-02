/** Slide X of Y, the notes toggle, the view buttons and the zoom. */
import {
  LayoutGrid,
  Maximize,
  Minus,
  PanelBottom,
  Play,
  Plus,
  RectangleHorizontal,
} from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { useSlides, useSlidesApi } from '../../shared/store/store';

import styles from './StatusBar.module.css';

const LEVELS = [400, 300, 200, 150, 100, 75, 66, 50, 33, 25];
const MIN = 10;
const MAX = 400;

export function StatusBar() {
  const store = useSlidesApi();
  const view = useSlides((state) => state.view);
  const showNotes = useSlides((state) => state.showNotes);
  const zoom = useSlides((state) => state.zoom);
  const fitScale = useSlides((state) => state.fitScale);
  const count = useSlides((state) => state.deck.slides.length);
  const at = useSlides((state) =>
    state.deck.slides.findIndex((slide) => slide.id === state.currentId),
  );
  const percent = Math.round((zoom === 'fit' ? fitScale : zoom) * 100);
  const setPercent = (value: number) =>
    store.getState().setZoom(Math.max(MIN, Math.min(MAX, value)) / 100);
  const canZoom = view !== 'sorter';
  const info = view === 'master' ? 'Slide Master' : `Slide ${String(at + 1)} of ${String(count)}`;

  return (
    <div className={styles.bar}>
      <span className={styles.info}>{info}</span>
      <span className={styles.spacer} />
      {view !== 'master' && (
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={showNotes}
          title="Show or hide the speaker notes"
          onClick={() => store.getState().set({ showNotes: !showNotes })}
        >
          <PanelBottom size={13} aria-hidden="true" />
          Notes
        </button>
      )}
      <div className={styles.views}>
        <button
          type="button"
          className={styles.icon}
          aria-label="Normal"
          title="Normal"
          aria-pressed={view === 'normal'}
          onClick={() => store.getState().setView('normal')}
        >
          <RectangleHorizontal size={14} />
        </button>
        <button
          type="button"
          className={styles.icon}
          aria-label="Slide Sorter"
          title="Slide Sorter"
          aria-pressed={view === 'sorter'}
          onClick={() => store.getState().setView('sorter')}
        >
          <LayoutGrid size={14} />
        </button>
        <button
          type="button"
          className={styles.icon}
          aria-label="Slide Show"
          title="Slide Show from the current slide (Shift+F5)"
          onClick={() => {
            const state = store.getState();
            state.set({
              show: {
                from: Math.max(
                  0,
                  state.deck.slides.findIndex((slide) => slide.id === state.currentId),
                ),
                presenter: false,
              },
            });
          }}
        >
          <Play size={14} />
        </button>
      </div>
      <div className={styles.zoom}>
        <button
          type="button"
          className={styles.icon}
          aria-label="Zoom Out"
          title="Zoom Out"
          disabled={!canZoom}
          onClick={() => setPercent(percent - 10)}
        >
          <Minus size={13} />
        </button>
        <input
          className={styles.slider}
          type="range"
          aria-label="Zoom"
          min={MIN}
          max={MAX}
          step={1}
          disabled={!canZoom}
          value={percent}
          onChange={(event) => setPercent(event.target.valueAsNumber)}
        />
        <button
          type="button"
          className={styles.icon}
          aria-label="Zoom In"
          title="Zoom In"
          disabled={!canZoom}
          onClick={() => setPercent(percent + 10)}
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          className={styles.percent}
          title="Zoom level"
          disabled={!canZoom}
          onClick={(event) =>
            openContextMenu(event, [
              {
                label: 'Fit to Window',
                checked: zoom === 'fit',
                onSelect: () => store.getState().setZoom('fit'),
              },
              { type: 'separator' },
              ...LEVELS.map((level) => ({
                label: `${String(level)}%`,
                checked: zoom !== 'fit' && percent === level,
                onSelect: () => setPercent(level),
              })),
            ])
          }
        >
          {percent}%
        </button>
        <button
          type="button"
          className={styles.icon}
          aria-label="Fit to Window"
          title="Fit slide to current window"
          aria-pressed={zoom === 'fit'}
          disabled={!canZoom}
          onClick={() => store.getState().setZoom('fit')}
        >
          <Maximize size={13} />
        </button>
      </div>
    </div>
  );
}
