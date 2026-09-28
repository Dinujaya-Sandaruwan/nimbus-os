/** An item's name, or a field to edit it while it's being renamed. */
import { useEffect, useRef } from 'react';

import type { ProjectItem } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { renameItem } from './items';
import styles from './Project.module.css';

export function NameField({ item, offline }: { item: ProjectItem; offline: boolean }) {
  const store = useMontageStore();
  const renaming = useMontage((s) => s.renamingItem === item.id);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!renaming) return;
    input.current?.focus();
    input.current?.select();
  }, [renaming]);

  if (!renaming) {
    return (
      <span className={styles.name} data-offline={offline || undefined} title={item.name}>
        {item.name}
      </span>
    );
  }

  const finish = (save: boolean) => {
    const state = store.getState();
    if (state.renamingItem !== item.id) return;
    state.set({ renamingItem: null });
    const name = input.current?.value ?? '';
    if (!save) return;
    const next = renameItem(state.project, item.id, name);
    if (next !== state.project) state.commit('Rename', next);
  };

  return (
    <input
      ref={input}
      className={styles.nameInput}
      defaultValue={item.name}
      aria-label="Name"
      spellCheck={false}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(true);
        else if (event.key === 'Escape') finish(false);
      }}
      onBlur={() => {
        finish(true);
      }}
    />
  );
}
