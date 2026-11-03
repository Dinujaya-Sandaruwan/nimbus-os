import styles from './Panels.module.css';

interface Props {
  label: string;
  /** The value as read out beside the slider. */
  shown: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

/** A labelled slider, in the panels' look. */
export function PanelSlider({ label, shown, value, min, max, step, onChange }: Props) {
  const level = ((value - min) / (max - min)) * 100;
  return (
    <label className={styles.slider}>
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--level': `${level}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{shown}</output>
    </label>
  );
}
