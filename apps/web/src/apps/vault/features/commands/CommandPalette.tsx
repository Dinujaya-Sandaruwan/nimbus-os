import { Check, CornerDownLeft } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Highlighted, Palette } from '../../shared/ui/Palette';
import styles from '../../shared/ui/Palette.module.css';

import { rankCommands, type Command } from './commands';

interface CommandPaletteProps {
  commands: readonly Command[];
  /** The ids of those run lately, latest first. */
  recents: readonly string[];
  /** Closing is the caller's: anything slow shows on the app's own progress bar. */
  onRun: (command: Command) => void;
  onClose: () => void;
}

/** Everything the app can do, a few letters away. */
export function CommandPalette({ commands, recents, onRun, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(0);

  const ranked = useMemo(() => rankCommands(query, commands, recents), [query, commands, recents]);
  const current = Math.min(picked, Math.max(0, ranked.length - 1));

  const choose = (index: number) => {
    const chosen = ranked[index];
    if (chosen) onRun(chosen);
  };

  return (
    <Palette
      label="Commands"
      placeholder="Find a command…"
      inputLabel="Command name"
      listLabel="Commands"
      query={query}
      onQueryChange={(next) => {
        setQuery(next);
        setPicked(0);
      }}
      count={ranked.length}
      current={current}
      onPick={setPicked}
      onChoose={choose}
      onClose={onClose}
      hint={
        <>
          <span>↑↓ Move</span>
          <span>
            <CornerDownLeft size={11} /> Run
          </span>
          <span>esc Close</span>
        </>
      }
    >
      {ranked.map((item, index) => (
        <li
          key={item.id}
          role="option"
          aria-selected={index === current}
          className={`${styles.row} ${index === current ? styles.picked : ''}`}
          onMouseEnter={() => setPicked(index)}
          onClick={() => choose(index)}
        >
          <span className={styles.title}>
            <Highlighted text={item.name} positions={item.positions} />
          </span>
          {item.checked && <Check size={13} className={styles.icon} aria-label="On" />}
          {item.shortcut && <kbd className={styles.keys}>{item.shortcut}</kbd>}
        </li>
      ))}
      {ranked.length === 0 && <li className={styles.empty}>No commands match</li>}
    </Palette>
  );
}
