import { CornerDownLeft, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';

import { fuzzyMatch } from '../../shared/fuzzy';
import { folderOf, isNote, noteTitle } from '../../shared/resolve';
import { Highlighted, Palette } from '../../shared/ui/Palette';
import styles from '../../shared/ui/Palette.module.css';

interface TemplatePickerProps {
  /** The vault's notes and files, from its root. */
  files: readonly string[];
  folder: string;
  onChoose: (rel: string) => void;
  onClose: () => void;
}

/** Picks a note from the vault's templates folder, to put into the note that's open. */
export function TemplatePicker({ files, folder, onChoose, onClose }: TemplatePickerProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(0);

  const templates = useMemo(() => {
    const inside = `${folder}/`;
    return files
      .filter((rel) => rel.startsWith(inside) && isNote(rel))
      .map((rel) => ({
        rel,
        title: noteTitle(rel),
        place: folderOf(rel).slice(inside.length),
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [files, folder]);

  const ranked = useMemo(
    () =>
      templates
        .flatMap((template) => {
          if (!query) return [{ ...template, score: 0, positions: [] as readonly number[] }];
          const match = fuzzyMatch(query, template.title);
          return match ? [{ ...template, ...match }] : [];
        })
        .sort((a, b) => b.score - a.score),
    [templates, query],
  );
  const current = Math.min(picked, Math.max(0, ranked.length - 1));

  const choose = (index: number) => {
    const chosen = ranked[index];
    if (chosen) onChoose(chosen.rel);
  };

  return (
    <Palette
      label="Insert template"
      placeholder="Find a template…"
      inputLabel="Template name"
      listLabel="Templates"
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
            <CornerDownLeft size={11} /> Insert
          </span>
          <span>esc Close</span>
        </>
      }
    >
      {ranked.map((item, index) => (
        <li
          key={item.rel}
          role="option"
          aria-selected={index === current}
          className={`${styles.row} ${index === current ? styles.picked : ''}`}
          onMouseEnter={() => setPicked(index)}
          onClick={() => choose(index)}
        >
          <FileText size={13} className={styles.icon} aria-hidden />
          <span className={styles.title}>
            <Highlighted text={item.title} positions={item.positions} />
          </span>
          {item.place && <span className={styles.folder}>{item.place}</span>}
        </li>
      ))}
      {ranked.length === 0 && (
        <li className={styles.empty}>
          {templates.length ? 'No templates match' : `No notes in “${folder}” to use as templates`}
        </li>
      )}
    </Palette>
  );
}
