import { ChevronLeft, ChevronRight, Compass, HardDrive, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { upgradable, usePackagesStore } from '@/stores/packages';

import styles from './AppCenter.module.css';
import { CATEGORIES, catalogEntry, categoryById } from './catalog';
import { ProgressBar } from './components';
import { PackageDetail } from './Detail';
import {
  CatalogState,
  CategoryPage,
  DiscoverPage,
  InstalledPage,
  SearchPage,
  UpdatesPage,
} from './pages';
import { sameRoute, type Route } from './routes';

function titleOf(route: Route): string {
  switch (route.page) {
    case 'discover':
      return 'Discover';
    case 'category':
      return categoryById(route.id)?.title ?? 'Category';
    case 'installed':
      return 'Installed';
    case 'updates':
      return 'Updates';
    case 'search':
      return 'Search';
    case 'package':
      return catalogEntry(route.name)?.title ?? route.name;
  }
}

function initialRoute(args: AppProps['args']): Route {
  if (typeof args?.package === 'string') return { page: 'package', name: args.package };
  if (args?.page === 'updates' || args?.page === 'installed') return { page: args.page };
  return { page: 'discover' };
}

export default function AppCenterApp({ args }: AppProps) {
  const window = useWindow();
  const [history, setHistory] = useState(() => ({ stack: [initialRoute(args)], index: 0 }));
  const route = history.stack[history.index] ?? { page: 'discover' };
  const [query, setQuery] = useState('');

  const status = usePackagesStore((s) => s.status);
  const available = usePackagesStore((s) => s.available);
  const installed = usePackagesStore((s) => s.installed);
  const world = usePackagesStore((s) => s.world);
  const jobs = usePackagesStore((s) => s.jobs);
  const refresh = usePackagesStore((s) => s.refresh);
  const lists = useMemo(() => ({ available, installed, world }), [available, installed, world]);
  const updates = useMemo(() => upgradable(lists).length, [lists]);
  const active = jobs.find((job) => job.state === 'running');
  const hasCatalog = Object.keys(available).length > 0;

  useEffect(() => {
    if (usePackagesStore.getState().status === 'idle') void usePackagesStore.getState().load();
  }, []);

  const title = titleOf(route);
  useEffect(() => {
    window.setTitle(route.page === 'discover' ? 'App Center' : `${title} — App Center`);
  }, [title, route.page, window]);

  const navigate = (next: Route) => {
    setHistory((h) => {
      const current = h.stack[h.index];
      if (current && sameRoute(current, next)) return h;
      // Consecutive searches replace each other instead of piling up.
      const base = current?.page === 'search' && next.page === 'search' ? h.index : h.index + 1;
      const stack = [...h.stack.slice(0, base), next];
      return { stack, index: stack.length - 1 };
    });
  };

  const search = (text: string) => {
    setQuery(text);
    if (text.trim()) navigate({ page: 'search', query: text.trim() });
    else if (route.page === 'search') navigate({ page: 'discover' });
  };

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'Store',
        entries: [
          { label: 'Discover', onSelect: () => navigate({ page: 'discover' }) },
          { label: 'Installed', onSelect: () => navigate({ page: 'installed' }) },
          { label: 'Updates', onSelect: () => navigate({ page: 'updates' }) },
          { type: 'separator' },
          { label: 'Check for Updates', onSelect: refresh },
        ],
      },
    ],
    [refresh],
  );
  useAppMenus(window.id, menus);

  const nav = (target: Route, label: string, icon: React.ReactNode, badge?: number) => (
    <button
      type="button"
      className={styles.navItem}
      data-active={sameRoute(route, target) || undefined}
      onClick={() => {
        setQuery('');
        navigate(target);
      }}
    >
      <span className={styles.navIcon}>{icon}</span>
      {label}
      {badge ? <span className={styles.badge}>{badge}</span> : null}
    </button>
  );

  let page: React.ReactNode;
  if (route.page === 'installed' && status === 'ready') {
    page = <InstalledPage lists={lists} navigate={navigate} />;
  } else if (route.page === 'updates' && status === 'ready') {
    page = <UpdatesPage lists={lists} navigate={navigate} />;
  } else if (!hasCatalog) {
    page = <CatalogState />;
  } else if (route.page === 'discover') {
    page = <DiscoverPage lists={lists} navigate={navigate} />;
  } else if (route.page === 'category') {
    page = <CategoryPage id={route.id} lists={lists} navigate={navigate} />;
  } else if (route.page === 'search') {
    page = <SearchPage query={route.query} lists={lists} navigate={navigate} />;
  } else {
    page = (
      <PackageDetail
        name={route.page === 'package' ? route.name : ''}
        lists={lists}
        navigate={navigate}
      />
    );
  }

  return (
    <div className={styles.app}>
      <nav className={styles.sidebar} aria-label="App Center">
        <div
          className={styles.sidebarScroll}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) window.startDrag(event);
          }}
        >
          {nav({ page: 'discover' }, 'Discover', <Compass size={15} />)}
          <div className={styles.sidebarTitle}>Categories</div>
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <div key={category.id}>
                {nav({ page: 'category', id: category.id }, category.title, <Icon size={15} />)}
              </div>
            );
          })}
          <div className={styles.sidebarTitle}>Library</div>
          {nav({ page: 'installed' }, 'Installed', <HardDrive size={15} />)}
          {nav({ page: 'updates' }, 'Updates', <RefreshCw size={15} />, updates)}
        </div>
        {active && (
          <div className={styles.activity} aria-live="polite">
            <strong>{active.message}</strong>
            <ProgressBar value={active.progress} />
          </div>
        )}
      </nav>
      <div className={styles.main}>
        <div
          className={styles.toolbar}
          onPointerDown={(event) => {
            if ((event.target as HTMLElement).closest('button, input')) return;
            window.startDrag(event);
          }}
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) window.toggleMaximize();
          }}
        >
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Back"
            disabled={history.index === 0}
            onClick={() => setHistory((h) => ({ ...h, index: Math.max(0, h.index - 1) }))}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Forward"
            disabled={history.index >= history.stack.length - 1}
            onClick={() =>
              setHistory((h) => ({ ...h, index: Math.min(h.stack.length - 1, h.index + 1) }))
            }
          >
            <ChevronRight size={17} />
          </button>
          <div className={styles.toolbarTitle}>{title}</div>
          <label className={styles.search}>
            <Search size={13} />
            <input
              type="search"
              placeholder="Search packages"
              aria-label="Search packages"
              value={query}
              onChange={(event) => search(event.target.value)}
            />
          </label>
        </div>
        <div className={styles.content} key={JSON.stringify(route)}>
          {page}
        </div>
      </div>
    </div>
  );
}
