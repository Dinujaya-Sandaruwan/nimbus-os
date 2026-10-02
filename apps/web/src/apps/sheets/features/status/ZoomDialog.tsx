import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio } from '@/components/office/DialogFields';

import { activeSheetOf, useSheetsStore, ZOOM_MAX, ZOOM_MIN } from '../../shared/store/store';
import { zoomToSelection } from '../../shared/store/view';

import styles from './StatusBar.module.css';

/** The name DialogHost knows the Zoom dialog by. */
export const ZOOM_DIALOG = 'zoom';

const PRESETS = [200, 100, 75, 50, 25] as const;

/** Zoom: a magnification from Excel's list, or a custom one from 10% to 400%. */
export function ZoomDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [zoom] = useState(() => activeSheetOf(store.getState()).zoom);
  const preset = (PRESETS as readonly number[]).includes(zoom) ? zoom : null;
  const [choice, setChoice] = useState<number | 'fit' | 'custom'>(preset ?? 'custom');
  const [custom, setCustom] = useState(String(zoom));
  const customValue = Number(custom);
  const valid =
    choice !== 'custom' ||
    (Number.isFinite(customValue) && customValue >= ZOOM_MIN && customValue <= ZOOM_MAX);
  const ok = () => {
    if (!valid) return;
    onClose();
    if (choice === 'fit') zoomToSelection(store);
    else store.getState().setZoom(choice === 'custom' ? customValue : choice);
  };
  return (
    <Dialog title="Zoom" onOk={ok} onCancel={onClose} width={240}>
      <fieldset className={styles.zoomChoices}>
        <legend>Magnification</legend>
        {PRESETS.map((value) => (
          <Radio
            key={value}
            name="zoom"
            label={`${String(value)}%`}
            checked={choice === value}
            onChange={() => setChoice(value)}
          />
        ))}
        <Radio
          name="zoom"
          label="Fit selection"
          checked={choice === 'fit'}
          onChange={() => setChoice('fit')}
        />
        <div className={styles.custom}>
          <Radio
            name="zoom"
            label="Custom:"
            checked={choice === 'custom'}
            onChange={() => setChoice('custom')}
          />
          <input
            aria-label="Custom zoom"
            className={styles.customInput}
            inputMode="numeric"
            value={custom}
            data-invalid={!valid || undefined}
            onFocus={() => setChoice('custom')}
            onChange={(event) => setCustom(event.target.value.replace(/[^\d]/g, ''))}
          />
          %
        </div>
      </fieldset>
      {!valid && (
        <p className={styles.problem} role="alert">
          Enter a number from {ZOOM_MIN} to {ZOOM_MAX}.
        </p>
      )}
    </Dialog>
  );
}
