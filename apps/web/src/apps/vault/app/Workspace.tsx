import { Network, PanelLeft, PanelRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { fs } from '@/system/fs';

import { preloadNoteEditor } from '../features/editor/preload';
import { CommandPalette } from '../features/commands/CommandPalette';
import { commandsFromMenus } from '../features/commands/commands';
import { linkMention } from '../features/links/linkMention';
import { LinksPanel } from '../features/links/LinksPanel';
import { SearchPanel } from '../features/search/SearchPanel';
import { HoverPreviewHost } from '../features/reader/HoverPreview';
import { QuickSwitcher } from '../features/switcher/QuickSwitcher';
import { rememberVault } from '../features/vaults/recents';
import { VaultSwitcher } from '../features/vaults/VaultSwitcher';
import { TabBar } from '../features/tabs/TabBar';
import { TemplatePicker } from '../features/templates/TemplatePicker';
import {
  activate,
  activeTab,
  closeAll,
  closeOthers,
  closeTab,
  closeToRight,
  cycleTab,
  fromStored,
  goBack,
  goForward,
  moveTab,
  NO_TABS,
  openGraph,
  openHome,
  openNote,
  setMode,
  toStored,
  type TabMode,
  type TabsState,
} from '../features/tabs/tabs';
import { TagsPanel } from '../features/tags/TagsPanel';
import { FileTree } from '../features/tree/FileTree';
import { ancestors } from '../features/tree/model';
import { TreeToolbar } from '../features/tree/TreeToolbar';
import { buildLinkGraph, tagTree } from '../shared/links';
import { isNote, movedPath, Resolver } from '../shared/resolve';
import { TopLine } from '../shared/topLine';
import { ProgressBar, Skeleton } from '../shared/ui';
import { focusPane } from '../shared/ui/focus';
import { holdTyping, type TypingHold } from '../shared/ui/typingHold';

import { editMenu } from './editMenu';
import { extraCommands } from './extraCommands';
import { HomePane } from './HomePane';
import { NotePane } from './NotePane';
import { ResizeHandle } from './ResizeHandle';
import { Sidebar } from './Sidebar';
import { loadStored, saveStored } from './storage';
import type { Engine } from './useEngine';
import { PANEL_LIMITS, useLayout, withRecent } from './useLayout';
import { useSidePanels } from './useSidePanels';
import { useEditorActions } from './useEditorActions';
import { useInsertTemplate } from './useInsertTemplate';
import { useShortcuts } from './useShortcuts';
import { useVaultActions } from './useVaultActions';
import { VaultGraph } from './VaultGraph';
import { VaultProblem } from './VaultProblem';
import styles from './Workspace.module.css';

interface WorkspaceProps {
  engine: Engine;
  /** A note asked for from outside; a new nonce means go there again. */
  request: { rel: string; nonce: number } | null;
  onOpenVault: (path: string) => Promise<void>;
}

const OPEN_COMMANDS = 'View: Command Palette…';
const READ_EDIT = 'View: Editing';

const isDragArea = (target: EventTarget) =>
  !(target as HTMLElement).closest('button, input, [role="tab"]');

/** Composes the panels of one vault and carries requests between them. */
export function Workspace({ engine, request, onOpenVault }: WorkspaceProps) {
  const win = useWindow();
  const { root, index, store } = engine;
  const snapshot = useSyncExternalStore(index.subscribe, index.getSnapshot);
  const { files, facts, filesVersion, notesVersion, listed, status } = snapshot;

  const { layout, update } = useLayout(root);
  const [tabs, setTabs] = useState<TabsState>(NO_TABS);
  const [palette, setPalette] = useState<'notes' | 'commands' | 'templates' | 'vaults' | null>(
    null,
  );
  const [query, setQuery] = useState('');
  const [searchFocus, setSearchFocus] = useState(0);
  const [busy, setBusy] = useState(0);
  const [treeReveal, setTreeReveal] = useState<string | null>(null);

  const active = activeTab(tabs);
  const activeNote = active?.kind === 'note' ? active.rel : null;
  const shell = useRef<HTMLDivElement>(null);
  const panels = useSidePanels({
    shell,
    layout,
    update,
    showing: `${active?.id ?? ''}${activeNote ?? ''}`,
    focused: win.focused,
    measureAgain: status,
  });
  const { show: showPanel, toggle: togglePanel } = panels;

  const track = useCallback(<T,>(work: Promise<T>): Promise<T> => {
    setBusy((count) => count + 1);
    return work.finally(() => setBusy((count) => count - 1));
  }, []);

  const onSearch = useCallback(
    (next: string) => {
      setQuery(next);
      setSearchFocus((count) => count + 1);
      update({ leftPanel: 'search' });
      showPanel('left');
    },
    [update, showPanel],
  );
  const onExpandFolder = useCallback(
    (folder: string) =>
      update((current) =>
        current.expanded.includes(folder) ? {} : { expanded: [...current.expanded, folder] },
      ),
    [update],
  );
  const onMoved = useCallback(
    (from: string, to: string) =>
      update((current) => ({
        recents: current.recents.map((rel) => movedPath(rel, from, to)),
        expanded: current.expanded.map((rel) => movedPath(rel, from, to)),
      })),
    [update],
  );
  const templates = useInsertTemplate(engine, track);
  const [topLine] = useState(() => new TopLine());
  const [naming, setNaming] = useState<string | null>(null);
  const typing = useRef<TypingHold | null>(null);
  const named = useCallback(() => {
    const typed = typing.current?.take() ?? '';
    typing.current = null;
    setNaming(null);
    return typed;
  }, []);
  const onMakingNote = useCallback(() => {
    typing.current ??= holdTyping(shell.current);
    return preloadNoteEditor().catch(() => undefined);
  }, []);
  const onNoteFailed = useCallback(() => {
    typing.current?.drop();
    typing.current = null;
  }, []);
  const { nav, tree, newNoteIn, openToday } = useVaultActions(engine, {
    setTabs,
    track,
    onSearch,
    onExpandFolder,
    onMoved,
    onNameNote: setNaming,
    onMakingNote,
    onNoteFailed,
  });

  /* ------------------------------------------------------- tabs over time */

  // Tabs can only be put back once it's known which of their notes still exist.
  const [restored, setRestored] = useState(false);
  if (listed && !restored) {
    setRestored(true);
    setTabs((current) =>
      current.tabs.length ? current : fromStored(loadStored(root, 'tabs'), (rel) => files.has(rel)),
    );
  }

  useEffect(() => {
    if (restored) saveStored(root, 'tabs', toStored(tabs));
  }, [restored, root, tabs]);

  const [servedRequest, setServedRequest] = useState<number | null>(null);
  if (request && request.nonce !== servedRequest) {
    setServedRequest(request.nonce);
    setTabs((state) => openNote(state, request.rel));
  }

  // A note no tab shows any more can be let go of, once its text is safely out.
  const held = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(tabs.tabs.filter((tab) => tab.kind === 'note').map((tab) => tab.rel));
    for (const rel of held.current) if (!now.has(rel)) store.release(rel);
    held.current = now;
  }, [tabs, store]);

  // The graph keeps talking about the last note shown, even with it in front. The links panel
  // doesn't: it says the graph's showing, rather than listing a note that isn't on screen.
  const [lastNote, setLastNote] = useState<string | null>(null);
  if (activeNote && activeNote !== lastNote) setLastNote(activeNote);
  const contextRel = activeNote ?? (active?.kind === 'graph' ? lastNote : null);

  useEffect(() => {
    if (activeNote) update((current) => ({ recents: withRecent(current.recents, activeNote) }));
  }, [activeNote, update]);

  useEffect(() => {
    win.setTitle(activeNote ? activeNote.replace(/^.*\//, '').replace(/\.md$/i, '') : 'Vault');
  }, [win, activeNote]);

  /* ------------------------------------------------- what the panels share */

  /* eslint-disable react-hooks/exhaustive-deps -- the maps change in place; the versions say when */
  const resolver = useMemo(() => new Resolver(files.keys()), [files, filesVersion]);
  const notes = useMemo(() => [...files.keys()].filter(isNote), [files, filesVersion]);
  const links = useMemo(
    () => buildLinkGraph(files.keys(), facts),
    [files, facts, filesVersion, notesVersion],
  );
  /* eslint-enable react-hooks/exhaustive-deps */
  const tags = useMemo(() => tagTree(links.tags), [links]);
  const reading = status === 'crawling';

  /* ------------------------------------------------------------- actions */

  const openAnotherVault = useCallback(() => setPalette('vaults'), []);
  // Only once it has really opened, so a mistyped path doesn't stay in the list.
  useEffect(() => {
    if (status === 'crawling' || status === 'ready') rememberVault(root);
  }, [status, root]);

  const newNote = useCallback(() => newNoteIn(''), [newNoteIn]);
  const newFolder = useCallback(() => tree.newFolder(''), [tree]);
  const changeMode = (mode: TabMode) => {
    if (active) setTabs((state) => setMode(state, active.id, mode));
  };
  const toggleMode = () => {
    if (active?.kind === 'note') changeMode(active.mode === 'read' ? 'edit' : 'read');
  };
  const closeActive = () => {
    if (active) setTabs((state) => closeTab(state, active.id));
  };
  const showGraph = () => setTabs(openGraph);
  const newTab = () => setTabs(openHome);
  const back = () => setTabs(goBack);
  const forward = () => setTabs(goForward);
  const saveNow = () => {
    if (activeNote) void track(store.save(activeNote));
  };
  const showSearch = useCallback(() => {
    setSearchFocus((count) => count + 1);
    update({ leftPanel: 'search' });
    showPanel('left');
  }, [update, showPanel]);
  const searchFocusTaken = useCallback(() => setSearchFocus(0), []);
  /** Opens the file tree down to a file or folder and points it out. */
  const revealInTree = useCallback(
    (rel: string, isFolder: boolean) => {
      setTreeReveal(rel);
      showPanel('left');
      update((current) => ({
        leftPanel: 'files',
        expanded: [
          ...new Set([...current.expanded, ...ancestors(rel), ...(isFolder ? [rel] : [])]),
        ],
      }));
    },
    [update, showPanel],
  );

  useShortcuts(win.focused, {
    switcher: () => setPalette((open) => (open === 'notes' ? null : 'notes')),
    commands: () => setPalette((open) => (open === 'commands' ? null : 'commands')),
    toggleMode,
    save: saveNow,
    search: showSearch,
    back,
    forward,
    newNote: () => void newNote(),
    closeTab: closeActive,
    newTab,
    nextTab: () => setTabs((state) => cycleTab(state, 1)),
    previousTab: () => setTabs((state) => cycleTab(state, -1)),
    graph: showGraph,
    today: () => void openToday(),
  });

  const editorActions = useEditorActions(templates.editor);
  const [sourceMode, setSourceMode] = useState(false);
  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'New Note', shortcut: '⌥⇧N', onSelect: () => void newNote() },
          { label: 'New Folder', onSelect: () => void newFolder() },
          { label: 'New Tab', shortcut: '⌥⇧T', onSelect: () => setTabs(openHome) },
          { label: 'Open Note…', shortcut: '⌘O', onSelect: () => setPalette('notes') },
          { type: 'separator' },
          { label: 'Open Another Vault…', onSelect: openAnotherVault },
          { label: 'Show Vault in Files', onSelect: () => tree.reveal('') },
          { type: 'separator' },
          {
            label: 'Save',
            shortcut: '⌘S',
            disabled: !activeNote,
            onSelect: () => activeNote && void track(store.save(activeNote)),
          },
          {
            label: 'Close Tab',
            shortcut: '⌥⇧W',
            disabled: !active,
            onSelect: () => active && setTabs((state) => closeTab(state, active.id)),
          },
        ],
      },
      editMenu({
        tab: active?.kind === 'note' ? active.mode : null,
        run: editorActions.run,
        findFromRead: () => {
          if (!active) return;
          editorActions.whenOpen('find');
          setTabs((state) => setMode(state, active.id, 'edit'));
        },
      }),
      {
        label: 'View',
        entries: [
          { label: 'Command Palette…', shortcut: '⌥P', onSelect: () => setPalette('commands') },
          { type: 'separator' },
          {
            label: 'Editing',
            shortcut: '⌘E',
            disabled: active?.kind !== 'note',
            checked: active?.mode === 'edit',
            onSelect: () =>
              active &&
              setTabs((state) =>
                setMode(state, active.id, active.mode === 'read' ? 'edit' : 'read'),
              ),
          },
          {
            label: 'Source Mode',
            shortcut: '⌘⇧E',
            disabled: active?.kind !== 'note' || active.mode !== 'edit',
            checked: sourceMode && active?.kind === 'note' && active.mode === 'edit',
            onSelect: () => editorActions.run('source'),
          },
          { label: 'Graph', shortcut: '⌥⇧G', onSelect: () => setTabs(openGraph) },
          { type: 'separator' },
          {
            label: 'Sidebar',
            checked: panels.leftShown,
            onSelect: () => togglePanel('left'),
          },
          {
            label: 'Links Panel',
            checked: panels.rightShown,
            onSelect: () => togglePanel('right'),
          },
        ],
      },
      {
        label: 'Go',
        entries: [
          { label: 'Today’s Note', shortcut: '⌥⇧D', onSelect: () => void openToday() },
          { type: 'separator' },
          { label: 'Back', shortcut: '⌘[', onSelect: () => setTabs(goBack) },
          { label: 'Forward', shortcut: '⌘]', onSelect: () => setTabs(goForward) },
          {
            label: 'Search All Notes',
            shortcut: '⌘⇧F',
            onSelect: showSearch,
          },
        ],
      },
    ],
    [
      active,
      activeNote,
      panels.leftShown,
      panels.rightShown,
      togglePanel,
      showSearch,
      newNote,
      newFolder,
      openAnotherVault,
      openToday,
      store,
      editorActions,
      sourceMode,
      track,
      tree,
    ],
  );
  useAppMenus(win.id, menus);

  // A panel that's hidden can take the keyboard with it, so it goes back to the note.
  const leftShown = panels.leftShown;
  const rightShown = panels.rightShown;
  useEffect(() => {
    if (document.activeElement === document.body) focusPane(shell.current);
  }, [leftShown, rightShown]);

  /* ---------------------------------------------------------------- width */

  const leftPanel = useRef<HTMLElement>(null);
  const rightPanel = useRef<HTMLElement>(null);

  /* ---------------------------------------------------------------- views */

  const vaultSwitcher = palette === 'vaults' && (
    <VaultSwitcher
      root={root}
      home={fs.home()}
      io={engine.io}
      onOpen={onOpenVault}
      onClose={() => setPalette(null)}
    />
  );

  if (status === 'missing' || status === 'error') {
    return (
      <VaultProblem snapshot={snapshot} index={index} onOpenVault={openAnotherVault}>
        {vaultSwitcher}
      </VaultProblem>
    );
  }
  if (status === 'checking') {
    return (
      <div
        className={styles.waiting}
        role="status"
        aria-label="Opening the vault"
        onPointerDown={win.startDrag}
      >
        <ProgressBar />
        <div className={styles.waitingBody}>
          <Skeleton />
        </div>
      </div>
    );
  }

  const expanded = new Set(layout.expanded);
  // In a narrow window the sidebar comes and goes over the note, leaving the bar as it was.
  const sidebarBeside = panels.leftShown && !panels.leftFloats;
  const startDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (isDragArea(event.target)) win.startDrag(event);
  };
  const toggleMaximize = (event: React.MouseEvent<HTMLElement>) => {
    if (isDragArea(event.target)) win.toggleMaximize();
  };

  return (
    <HoverPreviewHost
      root={engine.root}
      io={engine.io}
      index={engine.index}
      nav={nav}
      resolver={resolver}
      listed={listed}
    >
      <div ref={shell} className={styles.shell} data-vault-shell>
        {panels.floating && <div className={styles.scrim} onClick={panels.closeFloating} />}
        {panels.leftShown && (
          <aside
            ref={leftPanel}
            className={styles.left}
            style={{ width: layout.leftWidth }}
            aria-label="Files, search and tags"
          >
            <div
              className={styles.leftBar}
              onPointerDown={startDrag}
              onDoubleClick={toggleMaximize}
            >
              <button
                type="button"
                className={styles.barButton}
                aria-label="Hide the sidebar"
                title="Hide the sidebar"
                onClick={() => togglePanel('left')}
              >
                <PanelLeft size={15} />
              </button>
            </div>
            <Sidebar
              snapshot={snapshot}
              panel={layout.leftPanel}
              onPanel={(leftPanel) => {
                if (leftPanel === 'search') showSearch();
                else update({ leftPanel });
              }}
              onOpenVault={openAnotherVault}
              toolbar={
                layout.leftPanel === 'files' && (
                  <TreeToolbar
                    sort={layout.treeSort}
                    onSort={(treeSort) => update({ treeSort })}
                    anyOpen={layout.expanded.length > 0}
                    onToggleAll={() =>
                      update((current) => ({
                        expanded: current.expanded.length
                          ? []
                          : [...snapshot.folders].filter(Boolean),
                      }))
                    }
                    canReveal={activeNote !== null}
                    onReveal={() => activeNote && revealInTree(activeNote, false)}
                    onNewNote={newNote}
                    onNewFolder={newFolder}
                  />
                )
              }
            >
              {layout.leftPanel === 'files' && (
                <FileTree
                  snapshot={snapshot}
                  activeRel={activeNote}
                  nav={nav}
                  actions={tree}
                  expanded={expanded}
                  onExpandedChange={(next) => update({ expanded: [...next] })}
                  reveal={treeReveal}
                  onRevealed={() => setTreeReveal(null)}
                  sort={layout.treeSort}
                />
              )}
              {layout.leftPanel === 'search' && (
                <SearchPanel
                  snapshot={snapshot}
                  index={index}
                  nav={nav}
                  query={query}
                  onQueryChange={setQuery}
                  focusSignal={searchFocus}
                  onFocusTaken={searchFocusTaken}
                  sort={layout.searchSort}
                  onSort={(searchSort) => update({ searchSort })}
                />
              )}
              {layout.leftPanel === 'tags' && (
                <TagsPanel
                  tree={tags}
                  reading={reading}
                  onSearch={(tag) => onSearch(`tag:${tag}`)}
                  open={new Set(layout.tagsOpen)}
                  onOpenChange={(next) => update({ tagsOpen: [...next] })}
                  sort={layout.tagSort}
                  onSort={(tagSort) => update({ tagSort })}
                />
              )}
            </Sidebar>
            {!panels.leftFloats && (
              <ResizeHandle
                label="Resize the sidebar"
                edge="right"
                panel={leftPanel}
                width={layout.leftWidth}
                {...PANEL_LIMITS.left}
                onResize={(leftWidth) => update({ leftWidth })}
              />
            )}
          </aside>
        )}

        <main className={styles.main}>
          <div
            className={`${styles.mainBar} ${sidebarBeside ? '' : styles.clearLights}`}
            onPointerDown={startDrag}
            onDoubleClick={toggleMaximize}
          >
            {!sidebarBeside && (
              <button
                type="button"
                className={styles.barButton}
                aria-label="Show the sidebar"
                title="Show the sidebar"
                onClick={() => togglePanel('left')}
              >
                <PanelLeft size={15} />
              </button>
            )}
            <TabBar
              state={tabs}
              store={store}
              actions={{
                activate: (id) => setTabs((state) => activate(state, id)),
                close: (id) => setTabs((state) => closeTab(state, id)),
                closeOthers: (id) => setTabs((state) => closeOthers(state, id)),
                closeToRight: (id) => setTabs((state) => closeToRight(state, id)),
                closeAll: () => setTabs(closeAll),
                move: (id, place) => setTabs((state) => moveTab(state, id, place)),
                newTab,
                reveal: (rel) => revealInTree(rel, false),
                showInFiles: (rel) => tree.reveal(rel),
              }}
            />
            <button
              type="button"
              className={styles.barButton}
              aria-label="Graph"
              title="Graph"
              aria-pressed={active?.kind === 'graph'}
              onClick={showGraph}
            >
              <Network size={15} />
            </button>
            <button
              type="button"
              className={styles.barButton}
              aria-label={panels.rightShown ? 'Hide the links panel' : 'Show the links panel'}
              title={panels.rightShown ? 'Hide the links panel' : 'Show the links panel'}
              onClick={() => togglePanel('right')}
            >
              <PanelRight size={15} />
            </button>
          </div>
          <div className={styles.pane}>
            {busy > 0 && <ProgressBar />}
            {(!active || active.kind === 'home') &&
              (listed || !restored) &&
              (restored ? (
                <HomePane
                  key={active?.id ?? 'none'}
                  snapshot={snapshot}
                  links={links}
                  recents={layout.recents}
                  nav={nav}
                  onSwitcher={() => setPalette('notes')}
                  onNewNote={newNote}
                  onToday={openToday}
                />
              ) : (
                <div className={styles.noteLoading} role="status" aria-label="Finding notes">
                  <ProgressBar />
                  <Skeleton />
                </div>
              ))}
            {active?.kind === 'note' && (
              <NotePane
                editor={templates.editor}
                takeEditorAction={editorActions.take}
                takeTyped={editorActions.takeTyped}
                sourceMode={sourceMode}
                onSourceMode={setSourceMode}
                onTopLine={topLine.set}
                tab={active}
                engine={engine}
                nav={nav}
                resolver={resolver}
                listed={listed}
                notes={notes}
                onModeChange={changeMode}
                onCloseTab={closeActive}
                onRevealFolder={(folder) => revealInTree(folder, true)}
                onRename={(name) => tree.rename(active.rel, name, false)}
                naming={naming === active.rel}
                onNamed={named}
                onTypedBody={editorActions.typeIn}
                backlinks={links.backlinks.get(active.rel)?.length ?? 0}
                onShowBacklinks={() => {
                  update({ rightTab: 'backlinks' });
                  showPanel('right');
                }}
                onBack={back}
                onForward={forward}
              />
            )}
            {active?.kind === 'graph' && (
              <VaultGraph
                engine={engine}
                files={files}
                links={links}
                activeRel={contextRel}
                reading={reading}
                nav={nav}
              />
            )}
            {palette === 'commands' && (
              <CommandPalette
                commands={[
                  ...commandsFromMenus(menus).filter(
                    ({ id }) => id !== OPEN_COMMANDS && id !== READ_EDIT,
                  ),
                  ...extraCommands({
                    activeNote,
                    toggleReadEdit: () =>
                      active &&
                      setTabs((state) =>
                        setMode(state, active.id, active.mode === 'read' ? 'edit' : 'read'),
                      ),
                    tabCount: tabs.tabs.length,
                    folders: [...snapshot.folders].filter(Boolean),
                    update,
                    revealInTree: (rel) => revealInTree(rel, false),
                    showInFiles: (rel) => tree.reveal(rel),
                    duplicate: (rel) => void tree.duplicate(rel),
                    trash: (rel) => void tree.trash(rel, false),
                    rename: setNaming,
                    insertTemplate: (rel) => {
                      void templates.prepare(rel).then(() => setPalette('templates'));
                    },
                    nextTab: () => setTabs((state) => cycleTab(state, 1)),
                    previousTab: () => setTabs((state) => cycleTab(state, -1)),
                    closeOthers: () => active && setTabs((state) => closeOthers(state, active.id)),
                    closeAll: () => setTabs(closeAll),
                  }),
                ]}
                recents={layout.recentCommands}
                onRun={(chosen) => {
                  setPalette(null);
                  update((current) => ({
                    recentCommands: withRecent(current.recentCommands, chosen.id),
                  }));
                  chosen.run();
                }}
                onClose={() => setPalette(null)}
              />
            )}
            {palette === 'templates' && templates.picking && (
              <TemplatePicker
                files={[...files.keys()]}
                folder={templates.picking.settings.templatesFolder}
                onChoose={(rel) => {
                  setPalette(null);
                  templates.insert(rel);
                }}
                onClose={() => setPalette(null)}
              />
            )}
            {palette === 'notes' && (
              <QuickSwitcher
                files={files}
                facts={facts}
                recents={layout.recents}
                listing={!listed}
                onOpen={(rel, newTab) => {
                  setPalette(null);
                  void nav.open(rel, { newTab });
                }}
                onCreate={async (name) => {
                  await nav.follow(name, '');
                  setPalette(null);
                }}
                onClose={() => setPalette(null)}
              />
            )}
            {vaultSwitcher}
          </div>
        </main>

        {panels.rightShown && (
          <aside
            ref={rightPanel}
            className={styles.right}
            style={{ width: layout.rightWidth }}
            aria-label="Links and outline"
          >
            {!panels.rightFloats && (
              <ResizeHandle
                label="Resize the links panel"
                edge="left"
                panel={rightPanel}
                width={layout.rightWidth}
                {...PANEL_LIMITS.right}
                onResize={(rightWidth) => update({ rightWidth })}
              />
            )}
            <LinksPanel
              tab={layout.rightTab}
              onTabChange={(rightTab) => update({ rightTab })}
              rel={activeNote}
              showingGraph={active?.kind === 'graph'}
              graph={links}
              facts={activeNote ? facts.get(activeNote) : undefined}
              index={index}
              nav={nav}
              reading={reading}
              notes={notes}
              topLine={topLine}
              onLinkMention={(place) =>
                activeNote ? linkMention(engine, resolver, activeNote, place) : Promise.resolve()
              }
            />
          </aside>
        )}
      </div>
    </HoverPreviewHost>
  );
}
