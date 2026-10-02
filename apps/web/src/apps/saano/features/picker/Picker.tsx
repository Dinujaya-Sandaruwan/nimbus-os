/**
 * The game picker: a window of game tiles Saano asks you to choose from.
 * The picked tile spins until its game is open.
 */
import { useState, type ComponentType } from 'react';

import type { IconProps } from '@/icons/AppIcon';

import styles from './Picker.module.css';

export interface PickerGame {
  id: string;
  name: string;
  description: string;
  icon: ComponentType<IconProps>;
}

interface PickerProps {
  games: PickerGame[];
  /** Opens a game; resolves to whether it opened. */
  onPick: (id: string) => Promise<boolean>;
}

export function Picker({ games, onPick }: PickerProps) {
  const [pending, setPending] = useState<string | null>(null);

  const pick = (id: string) => {
    if (pending) return;
    setPending(id);
    void onPick(id).then((opened) => {
      // An opened game closes this window; otherwise try again.
      if (!opened) setPending(null);
    });
  };

  return (
    <div className={styles.picker}>
      <header className={styles.header}>
        <h1 className={styles.title}>What should Saano play?</h1>
        <p className={styles.subtitle}>Pick a game and sit back. He has got this. Probably.</p>
      </header>
      <ul className={styles.grid} aria-busy={pending !== null}>
        {games.map(({ id, name, description, icon: Icon }) => (
          <li key={id}>
            <button
              type="button"
              className={styles.tile}
              title={description}
              disabled={pending !== null && pending !== id}
              aria-disabled={pending === id || undefined}
              data-pending={pending === id || undefined}
              onClick={() => pick(id)}
            >
              <span className={styles.icon}>
                <Icon size={56} />
                {pending === id && <span className={styles.spinner} aria-label="Opening" />}
              </span>
              <span className={styles.name}>{name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
