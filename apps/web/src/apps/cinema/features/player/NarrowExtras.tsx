import { ListVideo, PictureInPicture2, SkipBack, SkipForward } from 'lucide-react';

import { PanelSlider } from './PanelSlider';
import styles from './Panels.module.css';

export interface NarrowExtrasProps {
  volume: number;
  onVolume: (volume: number) => void;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
  hasChapters: boolean;
  onChapters: () => void;
  canFloat: boolean;
  onFloat: () => void;
}

/**
 * What a small window has no room for in the controls, at the top of Settings. The stylesheet shows
 * it only at the sizes where those controls have gone.
 */
export function NarrowExtras({
  volume,
  onVolume,
  onPrevious,
  onNext,
  hasChapters,
  onChapters,
  canFloat,
  onFloat,
}: NarrowExtrasProps) {
  return (
    <div className={styles.narrowExtras}>
      <div className={styles.narrowButtons}>
        {(onPrevious ?? onNext) && (
          <>
            <button type="button" disabled={!onPrevious} onClick={() => onPrevious?.()}>
              <SkipBack size={14} /> Previous
            </button>
            <button type="button" disabled={!onNext} onClick={() => onNext?.()}>
              <SkipForward size={14} /> Next
            </button>
          </>
        )}
        {hasChapters && (
          <button type="button" onClick={onChapters}>
            <ListVideo size={14} /> Chapters
          </button>
        )}
        {canFloat && (
          <button type="button" onClick={onFloat}>
            <PictureInPicture2 size={14} /> Float
          </button>
        )}
      </div>
      <div className={styles.narrowVolume}>
        <PanelSlider
          label="Volume"
          shown={`${Math.round(volume * 100).toString()}%`}
          value={volume}
          min={0}
          max={2}
          step={0.01}
          onChange={onVolume}
        />
      </div>
      <hr />
    </div>
  );
}
