import { RotateCcw, RotateCw } from 'lucide-react';

import { usePrefs, type PictureFit } from '../../shared/prefs';

import { PanelSlider } from './PanelSlider';
import styles from './Panels.module.css';
import { isPlain, PLAIN_LOOK, rotated, type PictureAspect, type PictureLook } from './pictureLook';

const FITS: { id: PictureFit; label: string }[] = [
  { id: 'fit', label: 'Fit' },
  { id: 'fill', label: 'Fill' },
  { id: 'stretch', label: 'Stretch' },
];

const ASPECTS: { id: PictureAspect; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '21:9', label: '21:9' },
];

const percent = (value: number) => `${Math.round(value * 100)}%`;

interface Props {
  look: PictureLook;
  onLook: (look: PictureLook) => void;
}

/** How the picture sits and looks. It's for this session, and saved frames don't include it. */
export function PictureControls({ look, onLook }: Props) {
  const fit = usePrefs((state) => state.fit);
  const update = usePrefs((state) => state.update);
  return (
    <>
      <h3>Picture</h3>
      <div className={styles.chips}>
        {FITS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={fit === id}
            // A shape set below decides this by itself.
            disabled={look.aspect !== 'auto'}
            onClick={() => update({ fit: id })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.chips} role="group" aria-label="Shape of the picture">
        {ASPECTS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={look.aspect === id}
            onClick={() => onLook({ ...look, aspect: id })}
          >
            {label}
          </button>
        ))}
      </div>
      <PanelSlider
        label="Zoom"
        shown={percent(look.zoom)}
        value={look.zoom}
        min={1}
        max={3}
        step={0.05}
        onChange={(zoom) => onLook({ ...look, zoom })}
      />
      <PanelSlider
        label="Brightness"
        shown={percent(look.brightness)}
        value={look.brightness}
        min={0.5}
        max={2}
        step={0.05}
        onChange={(brightness) => onLook({ ...look, brightness })}
      />
      <PanelSlider
        label="Contrast"
        shown={percent(look.contrast)}
        value={look.contrast}
        min={0.5}
        max={2}
        step={0.05}
        onChange={(contrast) => onLook({ ...look, contrast })}
      />
      <div className={styles.chips}>
        <button type="button" onClick={() => onLook(rotated(look))}>
          <RotateCw size={12} /> Rotate 90°
        </button>
        <button type="button" disabled={isPlain(look)} onClick={() => onLook(PLAIN_LOOK)}>
          <RotateCcw size={12} /> Reset
        </button>
      </div>
    </>
  );
}
