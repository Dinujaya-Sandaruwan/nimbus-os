import { ArrowLeft, ArrowRight, ExternalLink, Plus, RotateCw, Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useLatest } from '@/hooks/useLatest';
import { hostOf, parseAddress } from '@/lib/address';
import { openContextMenu } from '@/shell/menu/context-menu';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { useBrowsingStore } from '@/stores/browsing';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';
import {
  GUEST_PREFIX,
  guestAddress,
  guestPath,
  isGuestAddress,
  prepareGuestWeb,
} from '@/system/network/guest-web';
import { frameUrl, webAccess } from '@/system/network/web-access';

import { AddressBar } from './AddressBar';
import { ErrorView, Favicon, HistoryPage, StartPage } from './pages';
import styles from './Web.module.css';

const START = 'nimbus:start';

interface Entry {
  url: string;
  title: string;
}

interface Tab {
  id: number;
  entries: Entry[];
  index: number;
  /**
   * What the frame shows. `src` only changes when the app navigates, so a
   * page that navigates itself (a form post) is not reloaded as a GET.
   */
  frame: { key: number; pending: string | null; src: string | null };
  /** The next report from the page replaces the entry (it may have redirected). */
  expectReport: boolean;
  loading: boolean;
  icon: string | null;
  error: { title: string; message: string } | null;
}

let nextId = 1;

function isInternal(url: string): boolean {
  return url.startsWith('nimbus:');
}

function titleFor(url: string): string {
  if (url === START) return 'Start Page';
  if (url === 'nimbus:history') return 'History';
  if (url.startsWith('file:')) return basename(decodeURIComponent(new URL(url).pathname));
  return hostOf(url);
}

/** Moves a tab to `url`: `push` adds a history entry, `index` revisits one. */
function goTo(tab: Tab, url: string, how: 'push' | 'replace' | { index: number }): Tab {
  let entries = tab.entries;
  let index = tab.index;
  if (how === 'push') {
    entries = [...entries.slice(0, index + 1), { url, title: titleFor(url) }];
    index = entries.length - 1;
  } else if (how === 'replace') {
    entries = entries.map((e, i) => (i === index ? { url, title: titleFor(url) } : e));
  } else {
    index = how.index;
  }
  const internal = isInternal(url);
  return {
    ...tab,
    entries,
    index,
    frame: { key: nextId++, pending: internal ? null : url, src: null },
    expectReport: !internal,
    loading: !internal,
    icon: null,
    error: null,
  };
}

function createTab(url: string): Tab {
  const blank: Tab = {
    id: nextId++,
    entries: [],
    index: -1,
    frame: { key: 0, pending: null, src: null },
    expectReport: false,
    loading: false,
    icon: null,
    error: null,
  };
  return goTo(blank, url, 'push');
}

function current(tab: Tab): Entry {
  return tab.entries[tab.index] ?? { url: START, title: 'Start Page' };
}

/** Where a frame's content comes from, for web pages and local files. */
async function resolveFrame(
  url: string,
): Promise<{ src: string; title?: string } | { error: Tab['error'] }> {
  if (url.startsWith('file:')) {
    const path = decodeURIComponent(new URL(url).pathname);
    try {
      const bytes = await fs.read(path);
      const type = typeOfName(path).mime;
      const src = URL.createObjectURL(new Blob([bytes], { type }));
      // Local pages have no page script to report their title, so read it here.
      const title =
        type === 'text/html'
          ? /<title[^>]*>([^<]*)<\/title>/i
              .exec(new TextDecoder().decode(bytes.subarray(0, 64 * 1024)))?.[1]
              ?.trim()
          : undefined;
      return title ? { src, title } : { src };
    } catch (error) {
      return {
        error: {
          title: 'The file can’t be opened',
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }
  if (isGuestAddress(url)) {
    try {
      await prepareGuestWeb();
      return { src: guestPath(url) };
    } catch (error) {
      return {
        error: {
          title: 'The page can’t be shown',
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }
  return { src: frameUrl(await webAccess(), url) };
}

function launchUrl(args: AppProps['args']): string {
  if (typeof args?.url === 'string') return args.url;
  if (typeof args?.path === 'string') return `file://${encodeURI(args.path)}`;
  return START;
}

export default function WebApp({ args }: AppProps) {
  const window_ = useWindow();
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const [tabs, setTabs] = useState<Tab[]>(() => [createTab(launchUrl(args))]);
  const [activeId, setActiveId] = useState(() => tabs[0]?.id ?? 0);
  const [hover, setHover] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [direct, setDirect] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const frames = useRef(new Map<number, HTMLIFrameElement>());
  const resolving = useRef(new Set<number>());
  const blobs = useRef(new Map<number, string>());
  const bookmarks = useBrowsingStore((s) => s.bookmarks);
  const recordVisit = useBrowsingStore((s) => s.recordVisit);
  const updateTitle = useBrowsingStore((s) => s.updateTitle);
  const toggleBookmark = useBrowsingStore((s) => s.toggleBookmark);

  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const entry = active ? current(active) : { url: START, title: 'Start Page' };
  const bookmarked = bookmarks.some((b) => b.url === entry.url);

  // New launches (a link or file opened elsewhere) arrive as new args.
  const [seenArgs, setSeenArgs] = useState(args);
  if (args !== seenArgs) {
    setSeenArgs(args);
    if (args?.url !== undefined || args?.path !== undefined) {
      const tab = createTab(launchUrl(args));
      setTabs([...tabs, tab]);
      setActiveId(tab.id);
    }
  }

  const update = (id: number, change: (tab: Tab) => Tab) =>
    setTabs((list) => list.map((t) => (t.id === id ? change(t) : t)));

  const navigate = (id: number, text: string) => {
    const address = parseAddress(text, home);
    if (!address) return;
    const url =
      address.kind === 'file'
        ? `file://${encodeURI(address.path)}`
        : address.kind === 'internal'
          ? `nimbus:${address.page}`
          : address.url;
    update(id, (tab) => goTo(tab, url, 'push'));
  };

  const openTab = (url = START, focus = true) => {
    const tab = createTab(url);
    setTabs((list) => [...list, tab]);
    setActiveId(tab.id);
    if (focus && url === START) setFocusToken((n) => n + 1);
  };

  const closeTab = (id: number) => {
    if (tabs.length === 1) {
      window_.close();
      return;
    }
    const index = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    if (id === activeId) setActiveId((rest[index] ?? rest[index - 1] ?? rest[0])?.id ?? 0);
  };

  const back = () =>
    active &&
    active.index > 0 &&
    update(active.id, (t) => goTo(t, t.entries[t.index - 1]?.url ?? START, { index: t.index - 1 }));
  const forward = () =>
    active &&
    active.index < active.entries.length - 1 &&
    update(active.id, (t) => goTo(t, t.entries[t.index + 1]?.url ?? START, { index: t.index + 1 }));
  const reload = () =>
    active && update(active.id, (t) => goTo(t, current(t).url, { index: t.index }));

  // Resolve frames that are waiting for an address or a file.
  useEffect(() => {
    for (const tab of tabs) {
      const { key, pending, src } = tab.frame;
      if (src !== null || pending === null || resolving.current.has(key)) continue;
      resolving.current.add(key);
      void resolveFrame(pending).then((result) => {
        resolving.current.delete(key);
        if ('src' in result && result.src.startsWith('blob:')) blobs.current.set(key, result.src);
        if ('src' in result && /^https?:/.test(pending) && !isGuestAddress(pending)) {
          setDirect(!result.src.includes('?url='));
        }
        setTabs((list) =>
          list.map((t) =>
            t.frame.key !== key
              ? t
              : 'src' in result
                ? {
                    ...t,
                    frame: { ...t.frame, src: result.src },
                    entries: result.title
                      ? t.entries.map((e, i) =>
                          i === t.index ? { ...e, title: result.title ?? e.title } : e,
                        )
                      : t.entries,
                  }
                : { ...t, loading: false, error: result.error },
          ),
        );
      });
    }
    // Free local files once their frame is gone.
    const live = new Set(tabs.map((t) => t.frame.key));
    for (const [key, url] of blobs.current) {
      if (!live.has(key)) {
        URL.revokeObjectURL(url);
        blobs.current.delete(key);
      }
    }
  }, [tabs]);

  // Revoke everything when the window closes.
  useEffect(() => {
    const map = blobs.current;
    return () => {
      for (const url of map.values()) URL.revokeObjectURL(url);
    };
  }, []);

  /** A page says where it is and what it's called. */
  const pageReported = (tab: Tab, url: string, title: string, icon: string | null) => {
    if (tab.expectReport || url === current(tab).url) {
      if (tab.expectReport) recordVisit(url, title);
      else updateTitle(url, title);
      update(tab.id, (t) => ({
        ...t,
        expectReport: false,
        icon,
        entries: t.entries.map((e, i) =>
          i === t.index ? { url, title: title || titleFor(url) } : e,
        ),
      }));
    } else {
      // The page navigated by itself (a form post): a new entry, same frame.
      recordVisit(url, title);
      update(tab.id, (t) => ({
        ...t,
        icon,
        entries: [...t.entries.slice(0, t.index + 1), { url, title: title || titleFor(url) }],
        index: t.index + 1,
      }));
    }
  };

  /** Pages from the machine can't report for themselves, but their frame can be read. */
  const onFrameLoad = (tab: Tab, frame: HTMLIFrameElement) => {
    update(tab.id, (t) => ({ ...t, loading: false }));
    if (!tab.frame.src?.startsWith(GUEST_PREFIX)) return;
    const page = frame.contentWindow;
    if (!page) return;
    const { pathname, search, hash } = page.location;
    const url = guestAddress(pathname + search + hash);
    if (url) pageReported(tab, url, page.document.title.trim(), null);
    // Show that a link inside the page is loading, as the app does for its own.
    page.addEventListener('beforeunload', () => {
      update(tab.id, (t) => ({ ...t, loading: true }));
    });
  };

  // Messages from pages, which only the frame they came from can send.
  const onMessage = useLatest((event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (data?.nimbus !== 1 || typeof data.type !== 'string') return;
    let tabId: number | null = null;
    for (const [id, frame] of frames.current) {
      if (frame.contentWindow === event.source) tabId = id;
    }
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab || tabId === null) return;
    const url = typeof data.url === 'string' ? data.url : null;
    switch (data.type) {
      case 'page': {
        if (!url || !/^https?:/.test(url)) return;
        const title = typeof data.title === 'string' ? data.title.trim() : '';
        const icon = typeof data.icon === 'string' && /^https?:/.test(data.icon) ? data.icon : null;
        pageReported(tab, url, title, icon);
        break;
      }
      case 'navigate':
        if (url) update(tab.id, (t) => goTo(t, url, 'push'));
        break;
      case 'open':
        if (url) openTab(url, false);
        break;
      case 'hover':
        if (tab.id === activeId) setHover(url);
        break;
      case 'error':
        update(tab.id, (t) => ({
          ...t,
          loading: false,
          expectReport: false,
          error: {
            title: typeof data.title === 'string' ? data.title : 'The page can’t be shown',
            message: typeof data.message === 'string' ? data.message : '',
          },
        }));
        break;
      case 'key': {
        // Re-dispatch desktop shortcuts pressed while the page had focus.
        const frame = frames.current.get(tab.id);
        frame?.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: String(data.key),
            code: String(data.code),
            altKey: data.altKey === true,
            shiftKey: data.shiftKey === true,
            ctrlKey: data.ctrlKey === true,
            metaKey: data.metaKey === true,
            bubbles: true,
            cancelable: true,
          }),
        );
        break;
      }
    }
  });

  useEffect(() => {
    const listener = (event: MessageEvent) => onMessage.current(event);
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [onMessage]);

  useEffect(() => {
    window_.setTitle(entry.title || 'Web');
  }, [entry.title, window_]);

  const openExternally = () => {
    if (!/^https?:/.test(entry.url)) return;
    const target = isGuestAddress(entry.url) ? guestPath(entry.url) : entry.url;
    window.open(target, '_blank', 'noopener,noreferrer');
  };

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'New Tab', shortcut: '⌥T', onSelect: () => openTab() },
          { label: 'Open Location…', shortcut: '⌥⇧L', onSelect: () => setFocusToken((n) => n + 1) },
          { label: 'Close Tab', shortcut: '⌥⇧W', onSelect: () => active && closeTab(active.id) },
          { type: 'separator' },
          {
            label: 'Open in a Browser Tab',
            disabled: !/^https?:/.test(entry.url),
            onSelect: openExternally,
          },
        ],
      },
      {
        label: 'View',
        entries: [{ label: 'Reload Page', shortcut: '⌥R', onSelect: reload }],
      },
      {
        label: 'History',
        entries: [
          { label: 'Back', shortcut: '⌥[', disabled: !active || active.index < 1, onSelect: back },
          {
            label: 'Forward',
            shortcut: '⌥]',
            disabled: !active || active.index >= active.entries.length - 1,
            onSelect: forward,
          },
          {
            label: 'Start Page',
            shortcut: '⌥⇧H',
            onSelect: () => active && navigate(active.id, START),
          },
          { type: 'separator' },
          { label: 'Show All History', shortcut: '⌥Y', onSelect: () => openTab('nimbus:history') },
        ],
      },
      {
        label: 'Bookmarks',
        entries: [
          {
            label: bookmarked ? 'Remove Bookmark' : 'Add Bookmark',
            disabled: isInternal(entry.url),
            onSelect: () => toggleBookmark({ url: entry.url, title: entry.title }),
          },
          ...(bookmarks.length ? [{ type: 'separator' as const }] : []),
          ...bookmarks.map((b) => ({
            label: b.title,
            onSelect: () => active && navigate(active.id, b.url),
          })),
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tabs, activeId, bookmarks, bookmarked, entry.url, entry.title],
  );
  useAppMenus(window_.id, menus);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    const code = event.code;
    if (code === 'KeyT' && !event.shiftKey) openTab();
    else if (code === 'KeyL' && event.shiftKey) setFocusToken((n) => n + 1);
    else if (code === 'KeyW' && event.shiftKey) {
      if (active) closeTab(active.id);
    } else if (code === 'KeyR' && !event.shiftKey) reload();
    else if (code === 'BracketLeft') back();
    else if (code === 'BracketRight') forward();
    else if (code === 'KeyH' && event.shiftKey) {
      if (active) navigate(active.id, START);
    } else if (code === 'KeyY' && !event.shiftKey) openTab('nimbus:history');
    else if (/^Digit[1-9]$/.test(code)) {
      const tab = code === 'Digit9' ? tabs.at(-1) : tabs[Number(code.slice(5)) - 1];
      if (tab) setActiveId(tab.id);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  if (!active) return null;

  return (
    <div ref={root} className={styles.web} tabIndex={-1} onKeyDown={onKeyDown}>
      <div
        className={styles.toolbar}
        onPointerDown={(event) => {
          if (!(event.target as HTMLElement).closest('button, input, li')) window_.startDrag(event);
        }}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button, input, li')) window_.toggleMaximize();
        }}
      >
        <div className={styles.navButtons}>
          <button
            type="button"
            aria-label="Back"
            title="Back"
            disabled={active.index < 1}
            onClick={back}
          >
            <ArrowLeft size={16} />
          </button>
          <button
            type="button"
            aria-label="Forward"
            title="Forward"
            disabled={active.index >= active.entries.length - 1}
            onClick={forward}
          >
            <ArrowRight size={16} />
          </button>
        </div>
        <AddressBar
          url={entry.url}
          focusToken={focusToken}
          onNavigate={(text) => navigate(active.id, text)}
          onDone={() => root.current?.focus()}
        />
        <div className={styles.navButtons}>
          <button
            type="button"
            aria-label="Reload"
            title="Reload"
            onClick={reload}
            data-spinning={active.loading || undefined}
          >
            <RotateCw size={15} />
          </button>
          <button
            type="button"
            aria-label={bookmarked ? 'Remove bookmark' : 'Add bookmark'}
            aria-pressed={bookmarked}
            title={bookmarked ? 'Remove Bookmark' : 'Add Bookmark'}
            disabled={isInternal(entry.url)}
            onClick={() => toggleBookmark({ url: entry.url, title: entry.title })}
          >
            <Star size={15} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className={styles.wideOnly}
            aria-label="Open in a browser tab"
            title="Open in a Browser Tab"
            disabled={!/^https?:/.test(entry.url)}
            onClick={openExternally}
          >
            <ExternalLink size={15} />
          </button>
          <button type="button" aria-label="New tab" title="New Tab" onClick={() => openTab()}>
            <Plus size={16} />
          </button>
        </div>
      </div>

      {tabs.length > 1 && (
        <div className={styles.tabs} role="tablist">
          {tabs.map((tab) => {
            const e = current(tab);
            return (
              <div
                key={tab.id}
                role="tab"
                tabIndex={0}
                aria-selected={tab.id === active.id}
                className={styles.tab}
                title={e.title}
                onClick={() => setActiveId(tab.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') setActiveId(tab.id);
                }}
                onAuxClick={(event) => {
                  if (event.button === 1) closeTab(tab.id);
                }}
                onContextMenu={(event) =>
                  openContextMenu(event, [
                    { label: 'New Tab', onSelect: () => openTab() },
                    {
                      label: 'Reload Tab',
                      onSelect: () =>
                        update(tab.id, (t) => goTo(t, current(t).url, { index: t.index })),
                    },
                    { label: 'Duplicate Tab', onSelect: () => openTab(e.url, false) },
                    { type: 'separator' },
                    { label: 'Close Tab', onSelect: () => closeTab(tab.id) },
                    {
                      label: 'Close Other Tabs',
                      disabled: tabs.length < 2,
                      onSelect: () => {
                        setTabs([tab]);
                        setActiveId(tab.id);
                      },
                    },
                  ])
                }
              >
                {tab.loading ? (
                  <span className={styles.spinner} />
                ) : (
                  <Favicon url={e.url} icon={tab.icon} size={14} />
                )}
                <span className={styles.tabTitle}>{e.title}</span>
                <button
                  type="button"
                  className={styles.tabClose}
                  aria-label={`Close ${e.title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    closeTab(tab.id);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className={styles.content}>
        {tabs.map((tab) => {
          const e = current(tab);
          const shown = tab.id === active.id;
          return (
            <div key={tab.id} className={styles.view} hidden={!shown}>
              {e.url === START ? (
                <StartPage direct={direct} onOpen={(url) => navigate(tab.id, url)} />
              ) : e.url === 'nimbus:history' ? (
                <HistoryPage onOpen={(url) => navigate(tab.id, url)} />
              ) : tab.frame.src ? (
                <iframe
                  key={tab.frame.key}
                  ref={(node) => {
                    if (node) frames.current.set(tab.id, node);
                    else frames.current.delete(tab.id);
                  }}
                  className={styles.frame}
                  title={e.title}
                  src={tab.frame.src}
                  // No allow-same-origin: web pages never share the desktop's origin.
                  // The machine's own pages must, or the service worker can't serve them.
                  sandbox={
                    tab.frame.src.startsWith(GUEST_PREFIX)
                      ? 'allow-scripts allow-forms allow-popups allow-modals allow-same-origin'
                      : 'allow-scripts allow-forms allow-popups allow-modals'
                  }
                  referrerPolicy="no-referrer"
                  onLoad={(event) => onFrameLoad(tab, event.currentTarget)}
                />
              ) : null}
              {tab.error && (
                <ErrorView
                  title={tab.error.title}
                  message={tab.error.message}
                  url={e.url}
                  onRetry={() => update(tab.id, (t) => goTo(t, current(t).url, { index: t.index }))}
                />
              )}
            </div>
          );
        })}
        {tabs.find((t) => t.id === activeId)?.loading && <div className={styles.progress} />}
        {hover && <div className={styles.status}>{hover}</div>}
      </div>
    </div>
  );
}
