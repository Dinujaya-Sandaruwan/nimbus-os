import type { LucideIcon } from 'lucide-react';
import { useMemo } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { Artwork } from './components/Artwork';
import { useDownloads } from './library/downloads';
import { useLibrary } from './library/store';
import type { Navigation, Section } from './navigation';
import pages from './Pages.module.css';
import styles from './Podcasts.module.css';
import { SECTIONS } from './sections';
import { showMenu } from './views/show-menu';

function useCounts(): Partial<Record<Section, number>> {
  const queue = useLibrary((s) => s.queue.length);
  const downloading = useDownloads((s) => Object.keys(s.active).length);
  return { queue, downloads: downloading };
}

function SectionButton({
  id,
  label,
  icon: Icon,
  nav,
  count,
}: {
  id: Section;
  label: string;
  icon: LucideIcon;
  nav: Navigation;
  count?: number | undefined;
}) {
  return (
    <button
      type="button"
      aria-current={nav.section === id && nav.route.view !== 'show' ? 'page' : undefined}
      onClick={() => nav.open(id)}
    >
      <Icon size={15} />
      <span>{label}</span>
      {count ? <span className={pages.badge}>{count}</span> : null}
    </button>
  );
}

export function Sidebar({
  nav,
  onDragStart,
}: {
  nav: Navigation;
  onDragStart: (event: React.PointerEvent<HTMLElement>) => void;
}) {
  const counts = useCounts();
  const subscriptions = useLibrary((s) => s.subscriptions);
  const shows = useMemo(
    () =>
      Object.values(subscriptions).sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
      ),
    [subscriptions],
  );
  const openShow = nav.route.view === 'show' ? nav.route.feedUrl : undefined;
  const [home, explore, ...library] = SECTIONS.slice(0, -1);
  const settings = SECTIONS.at(-1);

  return (
    <aside className={styles.sidebar}>
      <div
        className={styles.sidebarTop}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) onDragStart(event);
        }}
      />
      <div className={styles.shows}>
        <nav className={styles.sections}>
          {[home, explore].map(
            (section) => section && <SectionButton key={section.id} {...section} nav={nav} />,
          )}
        </nav>
        <div className={styles.sectionTitle}>Library</div>
        <nav className={styles.sections}>
          {library.map((section) => (
            <SectionButton key={section.id} {...section} nav={nav} count={counts[section.id]} />
          ))}
        </nav>
        {shows.length > 0 && (
          <>
            <div className={styles.sectionTitle}>Shows</div>
            <nav className={styles.sections}>
              {shows.map((show) => (
                <button
                  key={show.feedUrl}
                  type="button"
                  title={show.title}
                  aria-current={openShow === show.feedUrl ? 'page' : undefined}
                  onClick={() => nav.go({ view: 'show', feedUrl: show.feedUrl })}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    openContextMenu(event, showMenu(show));
                  }}
                >
                  <Artwork src={show.artwork} name={show.title} size={20} />
                  <span>{show.title}</span>
                  {show.unseen ? <span className={pages.badge}>{show.unseen}</span> : null}
                </button>
              ))}
            </nav>
          </>
        )}
      </div>
      {settings && (
        <nav className={styles.sections} style={{ padding: '6px 10px 10px' }}>
          <SectionButton {...settings} nav={nav} />
        </nav>
      )}
    </aside>
  );
}
