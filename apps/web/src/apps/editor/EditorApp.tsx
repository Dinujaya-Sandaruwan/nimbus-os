import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog, showSaveDialog } from '@/stores/file-dialogs';
import { useSessionStore } from '@/stores/session';
import { fs, fsEvents, type FileEntry } from '@/system/fs';
import { canWrite } from '@/system/fs/access';
import { basename, dirname, join } from '@/system/fs/paths';
import { isTextual, typeOfEntry } from '@/system/fs/types';
import { launchApp } from '@/system/launch';
import { useIsDark } from '@/system/theme';

import styles from './Editor.module.css';
import { languageForFile, languageName } from './languages';
import { monaco } from './monaco';
import { MAX_FONT, MIN_FONT, useEditorSettings } from './settings';

/** Files larger than this are not loaded into the editor. */
const MAX_SIZE = 8 * 1024 * 1024;

type LoadState = { kind: 'ready' } | { kind: 'loading' } | { kind: 'error'; message: string };

function looksBinary(bytes: Uint8Array): boolean {
  return bytes.subarray(0, 8000).includes(0);
}

export default function EditorApp({ args }: AppProps) {
  const window = useWindow();
  const session = useSessionStore();
  const home = session.user === 'root' ? '/root' : `/home/${session.user}`;
  const dark = useIsDark();
  const settings = useEditorSettings();

  const [path, setPath] = useState<string | null>(
    typeof args?.path === 'string' ? args.path : null,
  );
  const [load, setLoad] = useState<LoadState>(path ? { kind: 'loading' } : { kind: 'ready' });
  const [dirty, setDirty] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [changedOnDisk, setChangedOnDisk] = useState(false);
  const [language, setLanguage] = useState('plaintext');
  const [cursor, setCursor] = useState({ line: 1, column: 1, selected: 0 });

  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  /** Model version at the last load or save, to tell whether there are edits. */
  const savedVersion = useRef(0);
  /** The file on disk as last loaded or saved. */
  const disk = useRef<{ path: string | null; id: number; mtime: number; size: number }>({
    path: null,
    id: -1,
    mtime: 0,
    size: 0,
  });

  const name = path ? basename(path) : 'Untitled';
  const languages = useMemo(() => monaco.languages.getLanguages(), []);

  /* ---------------------------------------------------------- editor */

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const initial = useEditorSettings.getState();
    const editor = monaco.editor.create(container, {
      value: '',
      language: 'plaintext',
      automaticLayout: true,
      fontSize: initial.fontSize,
      fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-mono'),
      wordWrap: initial.wordWrap ? 'on' : 'off',
      minimap: { enabled: initial.minimap },
      tabSize: initial.tabSize,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      renderLineHighlight: 'all',
      padding: { top: 8 },
      fixedOverflowWidgets: true,
    });
    editorRef.current = editor;
    const model = editor.getModel();
    savedVersion.current = model?.getAlternativeVersionId() ?? 0;

    const subscriptions = [
      editor.onDidChangeModelContent(() => {
        setDirty(editor.getModel()?.getAlternativeVersionId() !== savedVersion.current);
      }),
      editor.onDidChangeCursorSelection(({ selection }) => {
        const selected = editor.getModel()?.getValueInRange(selection).length ?? 0;
        setCursor({
          line: selection.positionLineNumber,
          column: selection.positionColumn,
          selected,
        });
      }),
    ];
    editor.focus();
    return () => {
      for (const subscription of subscriptions) subscription.dispose();
      editor.getModel()?.dispose();
      editor.dispose();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    monaco.editor.setTheme(dark ? 'nimbus-dark' : 'nimbus-light');
  }, [dark]);

  useEffect(() => {
    editorRef.current?.updateOptions({
      fontSize: settings.fontSize,
      wordWrap: settings.wordWrap ? 'on' : 'off',
      minimap: { enabled: settings.minimap },
      tabSize: settings.tabSize,
      readOnly,
    });
  }, [settings.fontSize, settings.wordWrap, settings.minimap, settings.tabSize, readOnly]);

  useEffect(() => {
    window.setTitle(`${name}${dirty ? ' — Edited' : ''}`);
  }, [name, dirty, window]);

  /* ------------------------------------------------------------ files */

  const markSaved = (entry: FileEntry | null) => {
    savedVersion.current = editorRef.current?.getModel()?.getAlternativeVersionId() ?? 0;
    setDirty(false);
    setChangedOnDisk(false);
    disk.current = {
      path: entry?.path ?? null,
      id: entry?.id ?? -1,
      mtime: entry?.mtime ?? 0,
      size: entry?.size ?? 0,
    };
    if (entry) setReadOnly(!canWrite(entry, session));
  };

  const readInto = useCallback(
    async (target: string, keepView = false) => {
      const editor = editorRef.current;
      const model = editor?.getModel();
      if (!editor || !model) return;
      try {
        const entry = await fs.stat(target);
        if (!entry) throw new Error('The file no longer exists.');
        if (entry.size > MAX_SIZE) throw new Error('This file is too large to edit here.');
        const bytes = await fs.read(target);
        if (looksBinary(bytes)) throw new Error('This file is not text, so it can’t be edited.');
        const view = keepView ? editor.saveViewState() : null;
        const text = new TextDecoder().decode(bytes);
        // Keep the undo history when reloading changes made elsewhere.
        if (keepView)
          model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
        else model.setValue(text);
        const id = languageForFile(basename(target), languages);
        monaco.editor.setModelLanguage(model, id);
        setLanguage(id);
        if (view) editor.restoreViewState(view);
        markSaved(entry);
        setLoad({ kind: 'ready' });
      } catch (error) {
        setLoad({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
      }
    },
    // markSaved only reads refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [languages],
  );

  // Load the file whenever the document path changes, unless it is the file
  // just written by Save As.
  useEffect(() => {
    if (!path || disk.current.path === path) return;
    void readInto(path);
  }, [path, readInto]);

  // Notice changes made by other apps or the Terminal.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = fsEvents.on('change', (changes) => {
      const current = disk.current;
      if (!current.path || !changes.files.includes(current.id)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void fs.stat(current.path ?? '').then((entry) => {
          // Times have one-second resolution, so compare sizes as well.
          if (!entry || (entry.mtime === disk.current.mtime && entry.size === disk.current.size)) {
            return;
          }
          if (editorRef.current?.getModel()?.getAlternativeVersionId() === savedVersion.current) {
            void readInto(entry.path, true);
          } else {
            setChangedOnDisk(true);
          }
        });
      }, 300);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [readInto]);

  const write = async (target: string): Promise<boolean> => {
    const text = editorRef.current?.getModel()?.getValue() ?? '';
    try {
      const entry = await fs.write(target, text);
      markSaved(entry);
      return true;
    } catch (error) {
      await showDialog({
        title: `“${basename(target)}” couldn’t be saved.`,
        message: error instanceof Error ? error.message : String(error),
        windowId: window.id,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
      return false;
    }
  };

  const saveAs = async (): Promise<boolean> => {
    const target = await showSaveDialog({
      windowId: window.id,
      defaultName: path ? basename(path) : 'Untitled.txt',
      directory: path ? dirname(path) : join(home, 'Documents'),
    });
    if (!target) return false;
    if (!(await write(target))) return false;
    const model = editorRef.current?.getModel();
    const id = languageForFile(basename(target), languages);
    if (model) monaco.editor.setModelLanguage(model, id);
    setLanguage(id);
    setPath(target);
    return true;
  };

  const save = async (): Promise<boolean> => {
    if (!path || readOnly) return saveAs();
    return write(path);
  };

  const open = async () => {
    const target = await showOpenDialog({
      windowId: window.id,
      directory: path ? dirname(path) : undefined,
      accept: (entry) => isTextual(typeOfEntry(entry).category) || entry.size < 1024 * 1024,
    });
    if (!target) return;
    // An empty, untouched window is reused; otherwise open a new one.
    const model = editorRef.current?.getModel();
    if (!path && !dirty && model?.getValueLength() === 0) {
      setLoad({ kind: 'loading' });
      setPath(target);
    } else {
      launchApp('editor', { path: target });
    }
  };

  const revert = async () => {
    if (!path) return;
    const ok = await showDialog({
      title: `Revert “${name}” to the saved version?`,
      message: 'Your current changes will be lost.',
      windowId: window.id,
      buttons: [
        { label: 'Cancel', value: false, role: 'cancel' },
        { label: 'Revert', value: true, role: 'destructive' },
      ],
    });
    if (ok) await readInto(path, true);
  };

  // Registered for the window's whole life and checked against the model
  // itself, so a close right after typing (before React re-renders) still
  // asks.
  useCloseGuard(async () => {
    const version = editorRef.current?.getModel()?.getAlternativeVersionId();
    if (version === undefined || version === savedVersion.current) return true;
    const choice = await showDialog({
      title: `Do you want to save the changes you made to “${name}”?`,
      message: 'Your changes will be lost if you don’t save them.',
      windowId: window.id,
      buttons: [
        { label: 'Don’t Save', value: 'discard' },
        { label: 'Cancel', value: 'cancel', role: 'cancel' },
        { label: 'Save', value: 'save', role: 'default' },
      ],
    });
    if (choice === 'cancel') return false;
    if (choice === 'save') return save();
    return true;
  });

  /* ------------------------------------------------ commands and menus */

  const run = (action: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    void editor.getAction(action)?.run();
  };

  const paste = async () => {
    const editor = editorRef.current;
    const text = await navigator.clipboard.readText().catch(() => null);
    if (!editor || text === null) return;
    editor.focus();
    editor.executeEdits('paste', [
      { range: editor.getSelection() ?? new monaco.Range(1, 1, 1, 1), text },
    ]);
  };

  const zoom = (delta: number) => {
    const next = delta === 0 ? 13 : settings.fontSize + delta;
    settings.update({ fontSize: Math.min(MAX_FONT, Math.max(MIN_FONT, next)) });
  };

  // Keyboard shortcuts inside the editor; Alt is the system's modifier and
  // Ctrl+S would otherwise open the browser's save dialog.
  const latest = useRef({ save, saveAs, open, zoom });
  useEffect(() => {
    latest.current = { save, saveAs, open, zoom };
  });
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const { KeyMod, KeyCode } = monaco;
    const bindings: [number, () => void][] = [
      [KeyMod.Alt | KeyCode.KeyS, () => void latest.current.save()],
      [KeyMod.CtrlCmd | KeyCode.KeyS, () => void latest.current.save()],
      [KeyMod.Alt | KeyMod.Shift | KeyCode.KeyS, () => void latest.current.saveAs()],
      [KeyMod.Alt | KeyCode.KeyO, () => void latest.current.open()],
      [KeyMod.Alt | KeyCode.Equal, () => latest.current.zoom(1)],
      [KeyMod.Alt | KeyCode.Minus, () => latest.current.zoom(-1)],
      [KeyMod.Alt | KeyCode.Digit0, () => latest.current.zoom(0)],
    ];
    for (const [keys, handler] of bindings) editor.addCommand(keys, handler);
  }, []);

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'New Window', shortcut: '⌥N', onSelect: () => launchApp('editor') },
          { label: 'Open…', shortcut: '⌥O', onSelect: () => void open() },
          { type: 'separator' },
          { label: 'Save', shortcut: '⌥S', onSelect: () => void save() },
          { label: 'Save As…', shortcut: '⌥⇧S', onSelect: () => void saveAs() },
          { label: 'Revert to Saved', disabled: !path || !dirty, onSelect: () => void revert() },
        ],
      },
      {
        label: 'Edit',
        replace: true,
        entries: [
          { label: 'Undo', shortcut: '⌃Z', onSelect: () => run('undo') },
          { label: 'Redo', shortcut: '⌃⇧Z', onSelect: () => run('redo') },
          { type: 'separator' },
          { label: 'Cut', shortcut: '⌃X', onSelect: () => run('editor.action.clipboardCutAction') },
          {
            label: 'Copy',
            shortcut: '⌃C',
            onSelect: () => run('editor.action.clipboardCopyAction'),
          },
          { label: 'Paste', shortcut: '⌃V', onSelect: () => void paste() },
          { label: 'Select All', shortcut: '⌃A', onSelect: () => run('editor.action.selectAll') },
          { type: 'separator' },
          { label: 'Find', shortcut: '⌃F', onSelect: () => run('actions.find') },
          {
            label: 'Replace',
            shortcut: '⌃H',
            onSelect: () => run('editor.action.startFindReplaceAction'),
          },
          { type: 'separator' },
          {
            label: 'Toggle Comment',
            shortcut: '⌃/',
            onSelect: () => run('editor.action.commentLine'),
          },
          { label: 'Format Document', onSelect: () => run('editor.action.formatDocument') },
        ],
      },
      {
        label: 'View',
        entries: [
          {
            label: 'Word Wrap',
            checked: settings.wordWrap,
            onSelect: () => settings.update({ wordWrap: !settings.wordWrap }),
          },
          {
            label: 'Minimap',
            checked: settings.minimap,
            onSelect: () => settings.update({ minimap: !settings.minimap }),
          },
          { type: 'separator' },
          { label: 'Zoom In', shortcut: '⌥=', onSelect: () => zoom(1) },
          { label: 'Zoom Out', shortcut: '⌥-', onSelect: () => zoom(-1) },
          { label: 'Actual Size', shortcut: '⌥0', onSelect: () => zoom(0) },
        ],
      },
      {
        label: 'Go',
        entries: [
          { label: 'Go to Line…', shortcut: '⌃G', onSelect: () => run('editor.action.gotoLine') },
          {
            label: 'Command Palette…',
            shortcut: 'F1',
            onSelect: () => run('editor.action.quickCommand'),
          },
        ],
      },
    ],
    // Handlers read the latest render through closures rebuilt with these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, dirty, readOnly, settings.wordWrap, settings.minimap, settings.fontSize],
  );
  useAppMenus(window.id, menus);

  const setLanguageTo = (id: string) => {
    const model = editorRef.current?.getModel();
    if (model) monaco.editor.setModelLanguage(model, id);
    setLanguage(id);
  };

  return (
    <div className={styles.editor}>
      {changedOnDisk && (
        <div className={styles.banner} role="status">
          <span>“{name}” was changed by another app.</span>
          <button type="button" onClick={() => path && void readInto(path, true)}>
            Reload
          </button>
          <button type="button" onClick={() => setChangedOnDisk(false)}>
            Keep Mine
          </button>
        </div>
      )}
      <div className={styles.surface}>
        <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
        {load.kind === 'loading' && <div className={styles.message}>Opening {name}…</div>}
        {load.kind === 'error' && (
          <div className={styles.message} role="alert">
            {load.message}
          </div>
        )}
      </div>
      <div className={styles.status}>
        <span className={styles.grow}>
          Ln {cursor.line}, Col {cursor.column}
          {cursor.selected > 0 && ` (${cursor.selected} selected)`}
        </span>
        {readOnly && <span className={styles.readOnly}>Read Only</span>}
        <button
          type="button"
          title="Indentation"
          onClick={() => settings.update({ tabSize: settings.tabSize === 2 ? 4 : 2 })}
        >
          Spaces: {settings.tabSize}
        </button>
        <span>UTF-8</span>
        <select
          className={styles.language}
          aria-label="Language"
          value={language}
          onChange={(event) => setLanguageTo(event.target.value)}
        >
          {[...languages]
            .sort((a, b) =>
              languageName(a.id, languages).localeCompare(languageName(b.id, languages)),
            )
            .map((l) => (
              <option key={l.id} value={l.id}>
                {languageName(l.id, languages)}
              </option>
            ))}
        </select>
      </div>
    </div>
  );
}
