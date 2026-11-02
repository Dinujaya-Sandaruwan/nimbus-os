import { Lock } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';

import { formatBytes } from '@/lib/format';
import { fs } from '@/system/fs';
import { displayPath } from '@/system/fs/paths';

import { useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './Backstage.module.css';
import { setProperty, type TextProperty } from './properties';

/**
 * File › Info: where the workbook is kept, its protection, and its
 * properties, those a person sets (title, tags, author…) edited in place.
 */

const EDITABLE: readonly [TextProperty, string][] = [
  ['title', 'Title'],
  ['keywords', 'Tags'],
  ['category', 'Categories'],
  ['subject', 'Subject'],
  ['description', 'Comments'],
  ['company', 'Company'],
];

function stamp(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function PropertyField({
  id,
  label,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  value: string;
  onCommit: (value: string) => void;
}) {
  return (
    <>
      <dt>
        <label htmlFor={id}>{label}</label>
      </dt>
      <dd>
        <input
          // Remounted when the value changes elsewhere, such as by undo.
          key={value}
          id={id}
          className={styles.property}
          defaultValue={value}
          placeholder={`Add ${label.toLowerCase()}`}
          onBlur={(event) => {
            if (event.currentTarget.value.trim() !== value) onCommit(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
      </dd>
    </>
  );
}

/**
 * Protect Workbook, until protection comes with the Review tab: says
 * the workbook is open to changes.
 */
function Unprotected() {
  return (
    <div className={styles.infoBlock}>
      <button type="button" className={styles.infoButton} disabled>
        <Lock size={26} aria-hidden="true" />
        <span>Protect Workbook</span>
      </button>
      <div>
        <h2 className={styles.infoTitle}>Protect Workbook</h2>
        <p className={styles.infoText}>Control what types of changes people can make to this workbook.</p>
      </div>
    </div>
  );
}

export function InfoPage({ protect }: { protect?: ReactNode }) {
  const store = useSheetsStore();
  const name = useSheets((state) => state.name);
  const path = useSheets((state) => state.path);
  const savedVersion = useSheets((state) => state.savedVersion);
  // Properties change by edits, so the version says when to read them again.
  const version = useSheets((state) => state.version);
  const properties = useSheets((state) => state.engine.workbook.properties);
  const [measured, setMeasured] = useState<{ saved: number; size: number } | null>(null);
  const size = measured?.saved === savedVersion ? measured.size : null;
  const ids = useId();

  useEffect(() => {
    if (!path) return;
    let live = true;
    void fs.stat(path).then((entry) => {
      if (live && entry) setMeasured({ saved: savedVersion, size: entry.size });
    });
    return () => {
      live = false;
    };
  }, [path, savedVersion]);

  const field = (key: TextProperty, label: string) => (
    <PropertyField
      key={`${key}-${String(version)}`}
      id={`${ids}-${key}`}
      label={label}
      value={properties[key] ?? ''}
      onCommit={(value) => setProperty(store, key, value)}
    />
  );

  return (
    <>
      <h1 className={styles.heading}>Info</h1>
      <p className={styles.infoName}>{name}</p>
      <p className={styles.infoPath}>
        {path ? displayPath(path, fs.home()) : 'This workbook hasn’t been saved yet.'}
      </p>
      <div className={styles.infoSplit}>
        <div>{protect ?? <Unprotected />}</div>
        <div>
          <h2 className={styles.subheading}>Properties</h2>
          <dl className={styles.properties}>
            <dt>Size</dt>
            <dd>{size === null ? 'Not saved yet' : formatBytes(size)}</dd>
            {EDITABLE.map(([key, label]) => field(key, label))}
          </dl>
          <h2 className={styles.subheading}>Related Dates</h2>
          <dl className={styles.properties}>
            <dt>Last Modified</dt>
            <dd>{stamp(properties.modified)}</dd>
            <dt>Created</dt>
            <dd>{stamp(properties.created)}</dd>
          </dl>
          <h2 className={styles.subheading}>Related People</h2>
          <dl className={styles.properties}>
            {field('creator', 'Author')}
            <dt>Last Modified By</dt>
            <dd>{properties.lastModifiedBy ?? '—'}</dd>
          </dl>
        </div>
      </div>
    </>
  );
}
