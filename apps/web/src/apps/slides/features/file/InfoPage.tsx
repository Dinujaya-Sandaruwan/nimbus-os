import { useId } from 'react';

import { fs } from '@/system/fs';
import { displayPath } from '@/system/fs/paths';

import { useSlides, useSlidesApi } from '../../shared/store/store';

import styles from './Backstage.module.css';

/** File › Info: where the presentation is kept, and its properties. */

function stamp(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function InfoPage() {
  const store = useSlidesApi();
  const name = useSlides((state) => state.name);
  const path = useSlides((state) => state.path);
  const props = useSlides((state) => state.deck.props);
  const count = useSlides((state) => state.deck.slides.length);
  const titleId = useId();
  const title = props.title ?? '';
  return (
    <>
      <h1 className={styles.heading}>Info</h1>
      <p className={styles.infoName}>{name}</p>
      <p className={styles.infoPath}>{path ? displayPath(path, fs.home()) : 'Not saved yet'}</p>
      <h2 className={styles.subheading}>Properties</h2>
      <dl className={styles.properties}>
        <dt>
          <label htmlFor={titleId}>Title</label>
        </dt>
        <dd>
          <input
            key={title}
            id={titleId}
            className={styles.property}
            defaultValue={title}
            placeholder="Add title"
            onBlur={(event) => {
              const next = event.currentTarget.value.trim();
              if (next !== title)
                store
                  .getState()
                  .commit((deck) => ({ ...deck, props: { ...deck.props, title: next } }), 'Title');
            }}
          />
        </dd>
        <dt>Slides</dt>
        <dd>{count}</dd>
        <dt>Author</dt>
        <dd>{props.creator ?? '—'}</dd>
        <dt>Last modified by</dt>
        <dd>{props.lastModifiedBy ?? '—'}</dd>
        <dt>Created</dt>
        <dd>{stamp(props.created)}</dd>
        <dt>Last modified</dt>
        <dd>{stamp(props.modified)}</dd>
      </dl>
    </>
  );
}
