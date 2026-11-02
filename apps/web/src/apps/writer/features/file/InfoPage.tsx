import type { Node as PMNode } from 'prosemirror-model';
import { useEffect, useId, useState } from 'react';

import { formatBytes } from '@/lib/format';
import { fs } from '@/system/fs';
import { displayPath } from '@/system/fs/paths';

import { useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import styles from './Backstage.module.css';
import { withProperty, type TextProperty } from './properties';

/**
 * File › Info: where the document is kept and its properties, those a
 * person sets (title, tags, author…) edited in place, as in Word.
 */

const EDITABLE: readonly [TextProperty, string][] = [
  ['title', 'Title'],
  ['keywords', 'Tags'],
  ['description', 'Comments'],
  ['subject', 'Subject'],
  ['category', 'Categories'],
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

export function InfoPage({ words }: { words: (doc: PMNode) => number }) {
  const doc = useWriter((state) => state.editor.doc);
  const name = useWriter((state) => state.name);
  const path = useWriter((state) => state.path);
  const saved = useWriter((state) => state.saved);
  const pages = useWriter((state) => state.pageCount);
  const runBody = useWriter((state) => state.runBody);
  // The file's size, and the save it was measured after.
  const [measured, setMeasured] = useState<{ saved: PMNode; size: number } | null>(null);
  const size = measured?.saved === saved ? measured.size : null;
  const ids = useId();
  const properties = docAttrs(doc).properties;

  useEffect(() => {
    if (!path) return;
    let live = true;
    void fs.stat(path).then((entry) => {
      if (live && entry) setMeasured({ saved, size: entry.size });
    });
    return () => {
      live = false;
    };
  }, [path, saved]);

  const commit = (key: TextProperty, value: string) => {
    runBody((state, dispatch) => {
      const next = withProperty(docAttrs(state.doc).properties, key, value);
      dispatch?.(state.tr.setDocAttribute('properties', next));
      return true;
    }, false);
  };

  return (
    <>
      <h1 className={styles.heading}>Info</h1>
      <p className={styles.infoName}>{name}</p>
      <p className={styles.infoPath}>
        {path ? displayPath(path, fs.home()) : 'This document hasn’t been saved yet.'}
      </p>
      <h2 className={styles.subheading}>Properties</h2>
      <dl className={styles.properties}>
        <dt>Size</dt>
        <dd>{size === null ? '—' : formatBytes(size)}</dd>
        <dt>Pages</dt>
        <dd>{pages}</dd>
        <dt>Words</dt>
        <dd>{words(doc).toLocaleString()}</dd>
        {EDITABLE.map(([key, label]) => (
          <PropertyField
            key={key}
            id={`${ids}-${key}`}
            label={label}
            value={properties[key] ?? ''}
            onCommit={(value) => commit(key, value)}
          />
        ))}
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
        <PropertyField
          id={`${ids}-creator`}
          label="Author"
          value={properties.creator ?? ''}
          onCommit={(value) => commit('creator', value)}
        />
        <dt>Last Modified By</dt>
        <dd>{properties.lastModifiedBy ?? '—'}</dd>
      </dl>
    </>
  );
}
