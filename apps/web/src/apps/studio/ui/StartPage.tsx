/**
 * What a Studio window shows when launched without a file: open something,
 * start from a blank size, or start from a template.
 */
import { FileImage, FolderOpen, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename, dirname } from '@/system/fs/paths';

import { loadFile, openable, picturesFolder } from '../commands/file';
import { recentFiles } from '../commands/recents';
import { TEMPLATES, type Template } from '../commands/templates';
import { afterPaint } from '../commands/busy';
import { renderDocument } from '../engine/composite';
import { createDocument, type Doc } from '../engine/document';
import { toCanvas } from '../io/codec';
import { Spinner } from './Spinner';
import styles from './StartPage.module.css';

export interface StartChoice {
  doc: Doc;
  path: string | null;
  name: string;
  /** Opens File › New's dialog straight away. */
  askSize?: boolean;
}

const BLANKS = [
  { name: 'Photo', width: 4000, height: 3000, resolution: 300 },
  { name: 'Full HD', width: 1920, height: 1080, resolution: 72 },
  { name: 'Square Post', width: 1080, height: 1080, resolution: 72 },
  { name: 'Story', width: 1080, height: 1920, resolution: 72 },
  { name: 'A4', width: 2480, height: 3508, resolution: 300 },
  { name: 'Icon', width: 512, height: 512, resolution: 72 },
];

/** The tile's picture, drawn from the real template at a small size. */
function TemplateImage({ template }: { template: Template }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let cancelled = false;
    // One at a time after the page is up, so opening the window isn't held back.
    const handle = setTimeout(() => {
      if (cancelled) return;
      const doc = template.build(Math.min(1, 320 / Math.max(template.width, template.height)));
      const canvas = toCanvas(renderDocument(doc));
      canvas.className = styles.templateCanvas ?? '';
      box.replaceChildren(canvas);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [template]);
  return (
    <div
      ref={ref}
      className={styles.templateImage}
      style={{ aspectRatio: `${template.width} / ${template.height}` }}
    />
  );
}

function useRecents(): string[] {
  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    const paths = recentFiles();
    void Promise.all(paths.map((path) => fs.stat(path).catch(() => null))).then((entries) => {
      if (!cancelled) setRecents(paths.filter((_, i) => entries[i]));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return recents;
}

export function StartPage({ onChoose }: { onChoose: (choice: StartChoice) => void }) {
  const window = useWindow();
  const recents = useRecents();
  /** The control whose work is under way, by key. */
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (key: string, path: string): Promise<void> => {
    setError(null);
    setPending(key);
    try {
      const doc = await loadFile(path);
      onChoose({ doc, path, name: basename(path) });
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : String(failure);
      setError(`“${basename(path)}” couldn’t be opened. ${reason}`);
      setPending(null);
    }
  };

  const browse = async (): Promise<void> => {
    if (pending) return;
    setPending('open');
    const path = await showOpenDialog({
      windowId: window.id,
      directory: recents[0] ? dirname(recents[0]) : picturesFolder(),
      accept: openable,
      title: 'Open',
    });
    if (path) await open('open', path);
    else setPending(null);
  };

  /** Builds a document after the spinner has had a chance to show. */
  const start = async (key: string, make: () => StartChoice): Promise<void> => {
    if (pending) return;
    setPending(key);
    await afterPaint();
    onChoose(make());
  };

  return (
    <div className={styles.page}>
      <div
        className={styles.bar}
        onPointerDown={(event) => window.startDrag(event)}
        onDoubleClick={() => window.toggleMaximize()}
      >
        Studio
      </div>
      <div className={styles.columns} aria-busy={pending !== null}>
        <aside className={styles.side}>
          <button
            type="button"
            className={styles.primary}
            disabled={pending !== null}
            onClick={() => void browse()}
          >
            {pending === 'open' ? <Spinner size={14} /> : <FolderOpen size={15} />}
            Open a File…
          </button>
          <button
            type="button"
            className={styles.secondary}
            disabled={pending !== null}
            onClick={() =>
              void start('custom', () => ({
                doc: createDocument(1280, 800),
                path: null,
                name: 'Untitled',
                askSize: true,
              }))
            }
          >
            {pending === 'custom' ? <Spinner size={14} /> : <SlidersHorizontal size={15} />}
            Custom Size…
          </button>
          <h2 className={styles.heading}>Recent</h2>
          {recents.length === 0 && (
            <p className={styles.empty}>Pictures you open or save will show here.</p>
          )}
          <ul className={styles.recents}>
            {recents.map((path) => (
              <li key={path}>
                <button
                  type="button"
                  className={styles.recent}
                  title={path}
                  disabled={pending !== null}
                  onClick={() => void open(path, path)}
                >
                  {pending === path ? <Spinner size={14} /> : <FileImage size={15} />}
                  <span className={styles.recentName}>{basename(path)}</span>
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </aside>
        <main className={styles.main}>
          <h2 className={styles.heading}>Blank Canvas</h2>
          <div className={styles.blanks}>
            {BLANKS.map((blank) => {
              const fit = 44 / Math.max(blank.width, blank.height);
              return (
                <button
                  key={blank.name}
                  type="button"
                  className={styles.blank}
                  disabled={pending !== null}
                  onClick={() =>
                    void start(blank.name, () => ({
                      doc: createDocument(blank.width, blank.height, {
                        resolution: blank.resolution,
                      }),
                      path: null,
                      name: 'Untitled',
                    }))
                  }
                >
                  <span className={styles.blankArea}>
                    <span
                      className={styles.blankPage}
                      style={{ width: blank.width * fit, height: blank.height * fit }}
                    />
                    {pending === blank.name && (
                      <span className={styles.tileSpinner}>
                        <Spinner size={16} />
                      </span>
                    )}
                  </span>
                  <span className={styles.tileName}>{blank.name}</span>
                  <span className={styles.tileSize}>
                    {blank.width} × {blank.height}
                  </span>
                </button>
              );
            })}
          </div>
          <h2 className={styles.heading}>Templates</h2>
          <div className={styles.templates}>
            {TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                className={styles.template}
                disabled={pending !== null}
                onClick={() =>
                  void start(template.id, () => ({
                    doc: template.build(1),
                    path: null,
                    name: template.name,
                  }))
                }
              >
                <span className={styles.templateArea}>
                  <TemplateImage template={template} />
                  {pending === template.id && (
                    <span className={styles.tileSpinner}>
                      <Spinner size={18} />
                    </span>
                  )}
                </span>
                <span className={styles.tileName}>{template.name}</span>
                <span className={styles.tileSize}>
                  {template.width} × {template.height}
                </span>
              </button>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
