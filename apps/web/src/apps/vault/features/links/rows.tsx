import type { ComponentProps, ReactNode } from 'react';

import { usePreviewHover } from '../../shared/preview';
import { Spinner } from '../../shared/ui';

import styles from './LinksPanel.module.css';

/** A row naming a note, which previews it when the pointer rests there. */
export function NoteRow({ rel, ...props }: { rel: string } & ComponentProps<'button'>) {
  const hover = usePreviewHover(rel, { side: 'beside' });
  return <button type="button" className={styles.note} {...hover} {...props} />;
}

export function Stillreading({ children }: { children: ReactNode }) {
  return (
    <p className={styles.reading}>
      <Spinner size={12} />
      {children}
    </p>
  );
}
