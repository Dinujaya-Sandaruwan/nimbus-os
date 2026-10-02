import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio, Section } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { useWriter, ZOOM_MAX, ZOOM_MIN, type ZoomFit } from '../../shared/editor/store';

import styles from './View.module.css';

export const ZOOM_DIALOG = 'zoom';

type Choice = number | ZoomFit;

/** Word's Zoom to choices, down the columns as Word lays them out. */
const CHOICES: readonly { value: Choice; label: string }[] = [
  { value: 200, label: '200%' },
  { value: 100, label: '100%' },
  { value: 75, label: '75%' },
  { value: 'width', label: 'Page width' },
  { value: 'page', label: 'Whole page' },
];

/** Reads "150", "150%" or "150 %" as 150. */
function parsePercent(text: string): number | null {
  const value = Number.parseFloat(text.replace('%', ''));
  return Number.isFinite(value) ? Math.round(value) : null;
}

/**
 * View ▸ Zoom: a zoom from Word's list, one fitted to the page or its
 * width, or any percentage, with a preview of text at that size.
 */
export function ZoomDialog({ onClose }: { onClose: () => void }) {
  const zoom = useWriter((state) => state.zoom);
  const zoomFit = useWriter((state) => state.zoomFit);
  const set = useWriter((state) => state.set);
  const [fit, setFit] = useState<ZoomFit | null>(zoomFit);
  const [percent, setPercent] = useState(Math.round(zoom * 100));
  const name = useId();
  const chosen: Choice | null = fit ?? (CHOICES.some((c) => c.value === percent) ? percent : null);

  const choose = (value: Choice) => {
    if (typeof value === 'number') {
      setPercent(value);
      setFit(null);
    } else {
      setFit(value);
    }
  };

  return (
    <Dialog
      title="Zoom"
      width={380}
      onCancel={onClose}
      onOk={() => {
        onClose();
        set(fit ? { zoomFit: fit } : { zoom: percent / 100, zoomFit: null });
      }}
    >
      <Section title="Zoom to">
        <div className={styles.choices}>
          {CHOICES.map((choice) => (
            <Radio
              key={choice.label}
              label={choice.label}
              name={name}
              checked={chosen === choice.value}
              onChange={() => choose(choice.value)}
            />
          ))}
        </div>
      </Section>
      <div className={styles.percent}>
        <SpinField
          label="Percent:"
          value={percent}
          format={(value) => `${String(value)}%`}
          parse={parsePercent}
          step={10}
          min={ZOOM_MIN * 100}
          max={ZOOM_MAX * 100}
          onChange={(value) => {
            setPercent(value);
            setFit(null);
          }}
        />
      </div>
      <Section title="Preview">
        <div className={styles.preview} aria-hidden>
          <span style={{ fontSize: `${String((11 * percent) / 100)}pt` }}>AaBbCcDdEeXxYyZz</span>
        </div>
      </Section>
    </Dialog>
  );
}
