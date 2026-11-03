import { Network, X } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';

import type { DocumentStore } from '../../shared/data/DocumentStore';
import { useDocument } from '../../shared/data/useDocument';
import { noteTitle } from '../../shared/resolve';
import { Spinner } from '../../shared/ui';

import type { Tab, TabsState } from './tabs';
import styles from './TabBar.module.css';

interface TabBarProps {
  state: TabsState;
  store: DocumentStore;
  onActivate: (id: number) => void;
  onClose: (id: number) => void;
}

/** The row of open notes, each saying whether it's loading, saving or unsaved. */
export function TabBar({ state, store, onActivate, onClose }: TabBarProps) {
  return (
    <div className={styles.bar} role="tablist" aria-label="Open notes">
      {state.tabs.map((tab) => (
        <TabItem
          key={tab.id}
          tab={tab}
          store={store}
          active={tab.id === state.active}
          onActivate={onActivate}
          onClose={onClose}
        />
      ))}
    </div>
  );
}

interface TabItemProps {
  tab: Tab;
  store: DocumentStore;
  active: boolean;
  onActivate: (id: number) => void;
  onClose: (id: number) => void;
}

function TabItem({ tab, store, active, onActivate, onClose }: TabItemProps) {
  if (tab.kind === 'graph') {
    return (
      <TabShell
        tab={tab}
        active={active}
        title="Graph"
        label="Graph"
        icon={<Network size={13} />}
        onActivate={onActivate}
        onClose={onClose}
      />
    );
  }
  return (
    <NoteTab tab={tab} store={store} active={active} onActivate={onActivate} onClose={onClose} />
  );
}

function NoteTab({ tab, store, active, onActivate, onClose }: TabItemProps) {
  const doc = useDocument(store, tab.rel);
  const busy = doc.status === 'loading' || doc.saving;
  const label = noteTitle(tab.rel);
  return (
    <TabShell
      tab={tab}
      active={active}
      title={tab.rel}
      label={doc.dirty ? `${label}, not saved yet` : label}
      name={label}
      icon={busy ? <Spinner size={11} /> : doc.dirty ? <span className={styles.dirty} /> : null}
      onActivate={onActivate}
      onClose={onClose}
    />
  );
}

interface TabShellProps {
  tab: Tab;
  active: boolean;
  title: string;
  label: string;
  name?: string;
  icon: ReactNode;
  onActivate: (id: number) => void;
  onClose: (id: number) => void;
}

function TabShell({ tab, active, title, label, name, icon, onActivate, onClose }: TabShellProps) {
  const close = (event: MouseEvent) => {
    event.stopPropagation();
    onClose(tab.id);
  };
  return (
    <div
      className={`${styles.tab} ${active ? styles.active : ''}`}
      role="tab"
      aria-selected={active}
      aria-label={label}
      tabIndex={0}
      title={title}
      onClick={() => onActivate(tab.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onActivate(tab.id);
        }
      }}
      onAuxClick={(event) => {
        if (event.button === 1) close(event);
      }}
    >
      <span className={styles.icon}>{icon}</span>
      <span className={styles.name}>{name ?? label}</span>
      <button
        type="button"
        className={styles.close}
        aria-label={`Close ${name ?? label}`}
        onClick={close}
      >
        <X size={12} />
      </button>
    </div>
  );
}
