import { ChevronDown } from 'lucide-react';

import dialogStyles from '@/components/office/Dialog.module.css';
import { Check, Section, Select } from '@/components/office/DialogFields';
import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { optionDisabled, type SearchDirection, type Special } from './findDialog';
import styles from './FindReplaceDialog.module.css';
import type { FindOptions } from './search';

const LEFT: readonly (readonly [keyof FindOptions, string])[] = [
  ['matchCase', 'Match case'],
  ['wholeWords', 'Find whole words only'],
  ['wildcards', 'Use wildcards'],
];
const RIGHT: readonly (readonly [keyof FindOptions, string])[] = [
  ['prefix', 'Match prefix'],
  ['suffix', 'Match suffix'],
  ['ignorePunct', 'Ignore punctuation characters'],
  ['ignoreSpace', 'Ignore white-space characters'],
];

const DIRECTIONS = [
  ['all', 'All'],
  ['down', 'Down'],
  ['up', 'Up'],
] as const;

interface Props {
  /** Find or Replace, as the section under the options is titled. */
  title: string;
  options: FindOptions;
  direction: SearchDirection;
  specials: Special[];
  onOptions: (options: FindOptions) => void;
  onDirection: (direction: SearchDirection) => void;
  /** A Special menu code, typed into the box last in use. */
  onSpecial: (code: string) => void;
}

/** What the dialog's More >> shows: which way to search, how to match, and the Special codes. */
export function SearchOptions({
  title,
  options,
  direction,
  specials,
  onOptions,
  onDirection,
  onSpecial,
}: Props) {
  const check = ([key, label]: readonly [keyof FindOptions, string]) => (
    <Check
      key={key}
      label={label}
      checked={options[key]}
      disabled={optionDisabled(key, options)}
      onChange={(checked) => onOptions({ ...options, [key]: checked })}
    />
  );
  const special: MenuEntry[] = specials.map((entry) =>
    entry ? { label: entry[0], onSelect: () => onSpecial(entry[1]) } : { type: 'separator' },
  );
  return (
    <>
      <Section title="Search Options">
        <div className={styles.direction}>
          <Select
            label="Search:"
            value={direction}
            options={DIRECTIONS}
            onChange={(value) => onDirection(value as SearchDirection)}
          />
        </div>
        <div className={styles.options}>
          <div>{LEFT.map(check)}</div>
          <div>{RIGHT.map(check)}</div>
        </div>
      </Section>
      <Section title={title}>
        <div className={styles.row}>
          <button
            type="button"
            className={dialogStyles.button}
            aria-haspopup="menu"
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              useContextMenu.getState().open({ x: box.left, y: box.bottom + 2 }, special);
            }}
          >
            Special <ChevronDown size={10} />
          </button>
        </div>
      </Section>
    </>
  );
}
