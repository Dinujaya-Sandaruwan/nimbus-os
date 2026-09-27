/**
 * The pieces every game's screen is made of: a layout with a heads-up bar
 * above the play area, overlays for title, pause and game over screens,
 * and high score tables.
 */
import type { ReactNode } from 'react';

import styles from './Game.module.css';
import { TABLE_SIZE, useScores } from './store';

/**
 * A game window's content: an optional heads-up bar (`hud`) above the
 * play area. Overlays go in `children` next to the canvas.
 */
export function GameLayout({
  hud,
  children,
  background = '#000',
  titlebarInset = false,
}: {
  hud?: ReactNode;
  children: ReactNode;
  background?: string;
  /** Room for an overlay title bar's buttons above the heads-up bar. */
  titlebarInset?: boolean;
}) {
  return (
    <div className={styles.root} style={{ background }} data-inset={titlebarInset || undefined}>
      {hud && <div className={styles.hud}>{hud}</div>}
      <div className={styles.play}>{children}</div>
    </div>
  );
}

/** A labelled number in the heads-up bar. */
export function HudItem({
  label,
  value,
  align = 'start',
}: {
  label: string;
  value: ReactNode;
  align?: 'start' | 'center' | 'end';
}) {
  return (
    <div className={styles.hudItem} data-align={align}>
      <span className={styles.hudLabel}>{label}</span>
      <span className={styles.hudValue}>{value}</span>
    </div>
  );
}

/** Pushes the heads-up items after it to the far side. */
export function HudSpacer() {
  return <div className={styles.hudSpacer} />;
}

/**
 * A screen over the play area: the title screen, Paused, Game Over. The
 * game keeps showing underneath, dimmed unless `clear` is set.
 */
export function Overlay({
  title,
  subtitle,
  children,
  clear = false,
  accent,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  clear?: boolean;
  /** Colour of the title. */
  accent?: string;
}) {
  return (
    <div className={styles.overlay} data-clear={clear || undefined}>
      <div className={styles.panel}>
        {title && (
          <h2 className={styles.title} style={{ color: accent }}>
            {title}
          </h2>
        )}
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

/** A row of buttons in an overlay. */
export function OverlayActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

export function GameButton({
  children,
  onClick,
  primary = false,
  autoFocus = false,
}: {
  children: ReactNode;
  onClick: () => void;
  primary?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.button}
      data-primary={primary || undefined}
      autoFocus={autoFocus}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Key hints on a title screen: [["←", "→"], "Move"] pairs. */
export function Controls({ items }: { items: [keys: string[], action: string][] }) {
  return (
    <dl className={styles.controls}>
      {items.map(([keys, action]) => (
        <div key={action}>
          <dt>
            {keys.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
          </dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatDate(time: number): string {
  return new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** A high score table; `highlight` marks the score just set. */
export function ScoreTable({
  game,
  table,
  highlight = -1,
  format = (score) => score.toLocaleString(),
}: {
  game: string;
  table?: string;
  highlight?: number;
  format?: (score: number) => string;
}) {
  const scores = useScores(game, table);
  if (scores.length === 0) return <p className={styles.subtitle}>No scores yet.</p>;
  return (
    <ol className={styles.scores}>
      {scores.slice(0, TABLE_SIZE).map((entry, place) => (
        <li key={place} data-new={place === highlight || undefined}>
          <span className={styles.place}>{place + 1}</span>
          <span className={styles.name}>{entry.name}</span>
          {entry.detail && <span className={styles.detail}>{entry.detail}</span>}
          <span className={styles.date}>{formatDate(entry.date)}</span>
          <span className={styles.score}>{format(entry.score)}</span>
        </li>
      ))}
    </ol>
  );
}
