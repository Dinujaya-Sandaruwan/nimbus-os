import type { CSSProperties } from 'react';

import { useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import styles from './PageStories.module.css';
import { kindOf, pageNumberOf, parseStoryName, storyLabel, storyName, type Part } from './stories';
import { StoryDisplay, StoryEditor } from './StoryView';

const PARTS: readonly Part[] = ['headers', 'footers'];

/**
 * One page's header and footer, laid over its top and bottom margins.
 * Double-clicking a margin opens its story to type in, as in Word.
 */
export function PageStories({ index, count }: { index: number; count: number }) {
  const attrs = useWriter((state) => docAttrs(state.editor.doc));
  const open = parseStoryName(useWriter((state) => state.storyName));
  const set = useWriter((state) => state.set);
  const { page } = attrs;
  const { margins } = page;
  const number = index + 1;
  const kind = kindOf(number, page);
  const shown = pageNumberOf(number, page);

  return PARTS.map((part) => {
    const editing = open?.part === part && open.page === number;
    const header = part === 'headers';
    const zone: CSSProperties = header
      ? { top: 0, height: `${margins.top}pt` }
      : { bottom: 0, height: `${margins.bottom}pt` };
    const place: CSSProperties = {
      [header ? 'top' : 'bottom']: `${header ? margins.header : margins.footer}pt`,
      paddingLeft: `${margins.left + margins.gutter}pt`,
      paddingRight: `${margins.right}pt`,
    };
    const story = { attrs, part, kind, page: shown, count };
    return (
      <div
        key={part}
        className={styles.zone}
        style={zone}
        data-story-zone={part}
        data-editing={editing || undefined}
        // Keeps the cursor where it is in the body until a double-click.
        onMouseDown={(event) => {
          if (!editing) event.preventDefault();
        }}
        onDoubleClick={() => {
          if (!editing) set({ storyName: storyName(part, number), tab: 'header-footer' });
        }}
      >
        <div className={styles.story} style={place} data-part={part}>
          {editing ? (
            <StoryEditor key={`${part}:${kind}`} {...story} />
          ) : (
            Array.isArray(attrs[part][kind]) && <StoryDisplay {...story} />
          )}
          {editing && <span className={styles.tag}>{storyLabel(part, kind, page.evenAndOdd)}</span>}
        </div>
      </div>
    );
  });
}
