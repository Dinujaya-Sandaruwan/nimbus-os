import { useMemo, type ReactNode } from 'react';
import type { Node as PMNode } from 'prosemirror-model';

import type { Template } from '../../shared/model/templates';

import styles from './Backstage.module.css';

const styleClass = (style: unknown): string => {
  if (style === 'Title') return styles.pageTitle ?? '';
  if (style === 'Subtitle') return styles.pageSubtitle ?? '';
  if (typeof style === 'string' && style.startsWith('Heading')) return styles.pageHeading ?? '';
  return '';
};

function block(node: PMNode, key: number): ReactNode {
  if (node.type.name === 'table') {
    const cells: ReactNode[] = [];
    node.forEach((row, _, r) => {
      row.forEach((cell, __, c) => {
        cells.push(
          <span
            key={`${String(r)}-${String(c)}`}
            className={cell.attrs.background ? styles.pageTableHead : undefined}
          >
            {cell.textContent}
          </span>,
        );
      });
    });
    return (
      <span
        key={key}
        className={styles.pageTable}
        style={{ gridTemplateColumns: `repeat(${String(node.firstChild?.childCount ?? 1)}, 1fr)` }}
      >
        {cells}
      </span>
    );
  }
  const props = node.attrs.props as { align?: 'left' | 'center' | 'right' } | undefined;
  return (
    <span
      key={key}
      className={`${styleClass(node.attrs.style)} ${node.attrs.num ? (styles.pageItem ?? '') : ''}`}
      style={props?.align ? { textAlign: props.align } : undefined}
    >
      {node.attrs.num ? '• ' : ''}
      {node.textContent}
    </span>
  );
}

/** A template's first page in miniature, from its document, so the two can't disagree. */
export function TemplateThumbnail({ template }: { template: Template }) {
  const content = useMemo(() => {
    const blocks: ReactNode[] = [];
    template.build({ locale: 'en-US' }).forEach((node, _, index) => {
      blocks.push(block(node, index));
    });
    return blocks;
  }, [template]);
  return (
    <span className={`${styles.thumbnail ?? ''} ${styles.miniPage ?? ''}`} aria-hidden="true">
      {content}
    </span>
  );
}
