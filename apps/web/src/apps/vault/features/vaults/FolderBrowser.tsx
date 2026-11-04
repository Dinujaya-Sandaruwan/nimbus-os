import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Folder as FolderIcon,
  FolderOpen,
  Vault,
} from 'lucide-react';
import { useContext, useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { WindowContext } from '@/shell/window/WindowContext';
import { dirname } from '@/system/fs/paths';
import { VAULT_MARKER } from '@/system/vaults';

import { locateVault } from '../../shared/locate';
import type { VaultIo } from '../../shared/types';
import { IconButton, PendingButton, Spinner } from '../../shared/ui';
import { useModalFocus } from '../../shared/ui/focus';
import palette from '../../shared/ui/Palette.module.css';
import { usePending } from '../../shared/ui/usePending';

import { crumbsOf, folderName, subfolders, type Folder } from './folders';
import styles from './VaultSwitcher.module.css';

interface FolderBrowserProps {
  start: string;
  /** The vault this window has open. */
  root: string;
  home: string;
  io: Pick<VaultIo, 'list' | 'stat'>;
  /** Back to the recent vaults, when that's where this came from. */
  onBack: () => void;
  onOpen: (path: string) => Promise<void>;
  onClose: () => void;
}

/** A folder with more than this in it isn't looked through for vaults, only listed. */
const MOST_CHECKED = 200;

interface Shown {
  path: string;
  folders: Folder[];
  /** What opening it opens: itself, or the vault it's inside. */
  opens: string;
  failed: boolean;
}

/**
 * Walks the disk to a folder and opens the one it's in. The shared file dialog
 * can only finish on a file, which leaves a folder with no notes out of reach.
 */
export function FolderBrowser({
  start,
  root,
  home,
  io,
  onBack,
  onOpen,
  onClose,
}: FolderBrowserProps) {
  const [target, setTarget] = useState(start);
  // Where this starts isn't anyone's choice, and may be a huge parent: nothing to open by accident.
  const [walked, setWalked] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [picked, setPicked] = useState(-1);
  const { pending, run } = usePending();

  const list = useRef<HTMLUListElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(list, panel, useContext(WindowContext)?.focused ?? true);

  useEffect(() => {
    let stale = false;
    const opens = locateVault(target, io)
      .then((found) => found.root)
      .catch(() => target);
    void Promise.all([io.list(target), opens])
      .then(([entries, vault]) => {
        if (stale) return;
        setShown({ path: target, folders: subfolders(entries), opens: vault, failed: false });
        setPicked(-1);
      })
      .catch(() => {
        if (stale) return;
        setShown({ path: target, folders: [], opens: target, failed: true });
        setPicked(-1);
      });
    return () => {
      stale = true;
    };
  }, [target, io]);

  // Marks arrive after the list, so a big folder doesn't wait on a look inside each of its own.
  const [vaults, setVaults] = useState<ReadonlySet<string>>(new Set());
  const listed = shown?.folders;
  useEffect(() => {
    if (!listed) return;
    let stale = false;
    void Promise.all(
      listed.slice(0, MOST_CHECKED).map(({ path }) =>
        io.stat(`${path}/${VAULT_MARKER}`).then(
          (marker) => (marker ? path : null),
          () => null,
        ),
      ),
    ).then((found) => {
      if (!stale) setVaults(new Set(found.filter((path) => path !== null)));
    });
    return () => {
      stale = true;
    };
  }, [listed, io]);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [picked]);

  const here = shown?.path ?? target;
  const looking = shown?.path !== target;
  const folders = shown?.folders ?? [];
  const opens = shown?.opens ?? here;
  const alreadyOpen = !looking && opens === root;
  const canOpen = walked && !looking && !shown.failed && !alreadyOpen;

  const open = () => {
    if (!canOpen) return;
    run(async () => {
      await onOpen(opens);
      onClose();
    });
  };
  const walkTo = (path: string) => {
    setWalked(true);
    setTarget(path);
  };
  const goUp = () => {
    if (target !== '/') walkTo(dirname(target));
  };

  const keyDown = (event: KeyboardEvent) => {
    const folder = folders[picked];
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (event.key === 'ArrowUp' && event.altKey) goUp();
      else if (folders.length) {
        const by = event.key === 'ArrowDown' ? 1 : -1;
        const from = picked === -1 && by < 0 ? 0 : picked;
        setPicked((from + by + folders.length) % folders.length);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // With nothing picked, Return is the button at the bottom, as in any dialog.
      if (folder && !event.metaKey && !event.ctrlKey) walkTo(folder.path);
      else open();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (folder) walkTo(folder.path);
    } else if (event.key === 'ArrowLeft' || event.key === 'Backspace') {
      event.preventDefault();
      goUp();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  const say = () => {
    if (looking) return ' ';
    if (shown.failed) return 'This folder couldn’t be read.';
    if (!walked)
      return `Go into the folder to open. It’ll open here in place of “${folderName(root)}”.`;
    if (alreadyOpen && opens !== here) {
      return `This is part of “${folderName(opens)}”, open here already. A vault opens whole, from its top folder, so there’s nothing more to open.`;
    }
    if (alreadyOpen) return 'This vault is already open here.';
    const replaces = `Opens here in place of “${folderName(root)}”.`;
    if (opens !== here) return `This is inside the “${folderName(opens)}” vault. ${replaces}`;
    return `${replaces} Nothing is added to this folder until you make a note.`;
  };

  return (
    <div
      className={palette.backdrop}
      onMouseDown={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div
        ref={panel}
        className={`${palette.panel} ${styles.browser}`}
        role="dialog"
        aria-label="Choose a folder to open as a vault"
        onMouseDown={(event) => {
          event.stopPropagation();
          event.preventDefault();
        }}
        onKeyDown={keyDown}
      >
        <div className={styles.bar}>
          <IconButton aria-label="Recent vaults" onClick={onBack}>
            <ChevronLeft size={15} />
          </IconButton>
          <IconButton aria-label="Up a folder" disabled={target === '/'} onClick={goUp}>
            <ArrowUp size={14} />
          </IconButton>
          <nav className={styles.crumbs} aria-label="Where this is">
            {crumbsOf(here, home).map((crumb, index) => (
              <span key={crumb.path} className={styles.crumb}>
                {index > 0 && <ChevronRight size={11} className={palette.icon} />}
                <button
                  type="button"
                  aria-current={crumb.path === here ? 'location' : undefined}
                  onClick={() => walkTo(crumb.path)}
                >
                  {crumb.label}
                </button>
              </span>
            ))}
          </nav>
          {shown && looking && <Spinner size={13} />}
        </div>
        <ul
          ref={list}
          className={palette.list}
          role="listbox"
          aria-label="Folders"
          tabIndex={0}
          aria-activedescendant={folders[picked] ? `vault-folder-${picked}` : undefined}
        >
          {folders.map((folder, index) => (
            <li
              key={folder.path}
              id={`vault-folder-${index}`}
              role="option"
              aria-selected={index === picked}
              className={`${palette.row} ${index === picked ? palette.picked : ''}`}
              onMouseMove={() => setPicked(index)}
              onClick={() => walkTo(folder.path)}
            >
              {folder.path === target ? (
                <Spinner size={14} />
              ) : vaults.has(folder.path) || folder.path === root ? (
                <Vault size={14} className={palette.icon} />
              ) : (
                <FolderIcon size={14} className={palette.icon} />
              )}
              <span className={palette.title}>{folder.name}</span>
              {(vaults.has(folder.path) || folder.path === root) && (
                <span className={palette.folder}>
                  {folder.path === root ? 'Open here' : 'Vault'}
                </span>
              )}
              <ChevronRight size={13} className={palette.icon} />
            </li>
          ))}
          {!shown && (
            <li className={palette.empty}>
              <Spinner size={13} /> Looking in this folder…
            </li>
          )}
          {shown && !shown.failed && !folders.length && (
            <li className={palette.empty}>
              {canOpen ? 'No folders inside. It can still be opened.' : 'No folders inside.'}
            </li>
          )}
        </ul>
        <div className={styles.foot}>
          <span className={styles.say} role="status">
            {say()}
          </span>
          <PendingButton
            primary
            icon={<FolderOpen size={13} />}
            busy={pending}
            disabled={!canOpen}
            onClick={open}
          >
            {walked ? `Open “${folderName(opens)}”` : 'Choose a folder'}
          </PendingButton>
        </div>
      </div>
    </div>
  );
}
