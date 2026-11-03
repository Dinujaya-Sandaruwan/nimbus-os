import { Fragment } from 'react';

import { folderOf, noteTitle } from '../../shared/resolve';

import styles from './Note.module.css';

interface BreadcrumbProps {
  rel: string;
  /** Shows a folder in the file tree. */
  onRevealFolder: (folder: string) => void;
}

/**
 * The backticks people start folder names with only exist to sort them first
 * in Obsidian, so they're left out here where nothing is being sorted.
 */
const crumbName = (name: string) => name.replaceAll('`', '').trim() || name;

/** Where a note lives, quietly, with each folder a way to find it in the tree. */
export function Breadcrumb({ rel, onRevealFolder }: BreadcrumbProps) {
  const folder = folderOf(rel);
  const parts = folder ? folder.split('/') : [];
  return (
    <nav className={styles.crumbs} aria-label="Where this note is" title={rel}>
      {parts.map((part, index) => {
        const path = parts.slice(0, index + 1).join('/');
        return (
          <Fragment key={path}>
            <button
              type="button"
              className={styles.crumb}
              title={`Show ${path} in the file tree`}
              onClick={() => onRevealFolder(path)}
            >
              {crumbName(part)}
            </button>
            <span className={styles.crumbGap} aria-hidden="true">
              /
            </span>
          </Fragment>
        );
      })}
      <span className={styles.crumbNote} aria-current="page">
        {noteTitle(rel)}
      </span>
    </nav>
  );
}
