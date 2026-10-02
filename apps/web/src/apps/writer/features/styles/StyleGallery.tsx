import { ChevronDown, ChevronUp, RemoveFormatting, SquarePlus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import { Popover } from '@/components/office/Popover';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { clearFormatting } from '../../shared/editor/format';
import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import { runDeclarations, themeVars } from '../../shared/model/css';
import { docAttrs } from '../../shared/model/document';
import {
  displayName,
  quickStyles,
  resolveCharacterStyle,
  resolveParagraphStyle,
} from '../../shared/model/resolve';
import type { StyleDef, Styles } from '../../shared/model/types';
import { declarationsStyle } from '../../shared/ui/declarations';

import { applyStyle, currentStyle, shownStyles, usedStyles } from './apply';
import { STYLE_DIALOG } from './define';
import { setInGallery, updateToMatch } from './edit';
import { instanceEntries } from './instanceEntries';
import { RENAME_STYLE_DIALOG } from './RenameStyleDialog';
import styles from './StyleGallery.module.css';

/** Tiles a row of the ribbon's gallery shows; the arrows scroll a row at a time. */
const COLUMNS = 5;
/** A tile and the gap after it, as the strip lays them out. */
const TILE = 77;

/** The ribbon row the gallery sits in: the nearest ancestor that scrolls sideways. */
function scroller(node: HTMLElement | null): HTMLElement | null {
  for (let parent = node?.parentElement; parent; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowX !== 'visible') return parent;
  }
  return null;
}

/**
 * How many tiles fit a row once the ribbon's other groups have their room,
 * so a narrow window narrows the gallery, as Word's does, before the
 * ribbon has to scroll.
 */
function fitColumns(strip: HTMLElement, row: HTMLElement): number {
  const groups = [...row.children].map((child) => child.getBoundingClientRect());
  const content =
    Math.max(...groups.map((box) => box.right)) - Math.min(...groups.map((box) => box.left));
  const room = row.clientWidth - (content - strip.getBoundingClientRect().width);
  return Math.min(COLUMNS, Math.max(1, Math.floor((room - 1) / TILE)));
}

/** Big styles are drawn smaller, as Word's tiles are, so a title still fits. */
const tileSize = (size: number) => (size <= 11 ? size : 11 + (size - 11) / 2);

function sampleStyle(all: Styles, style: StyleDef): CSSProperties {
  const run =
    style.type === 'character'
      ? { ...resolveParagraphStyle(all, 'Normal').run, ...resolveCharacterStyle(all, style.id) }
      : resolveParagraphStyle(all, style.id).run;
  return declarationsStyle(runDeclarations({ ...run, size: tileSize(run.size ?? 11) }));
}

interface TileProps {
  all: Styles;
  style: StyleDef;
  current: boolean;
  onApply: (id: string) => void;
  menu: (style: StyleDef) => MenuEntry[];
}

function Tile({ all, style, current, onApply, menu }: TileProps) {
  const name = displayName(style);
  // Word marks paragraph styles with a ¶; character and linked styles go without.
  const paragraphOnly = style.type === 'paragraph' && !style.link;
  return (
    <button
      type="button"
      className={styles.tile}
      aria-pressed={current}
      title={name}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onApply(style.id)}
      onContextMenu={(event) => openContextMenu(event, menu(style))}
    >
      <span className={styles.sample} style={sampleStyle(all, style)}>
        AaBbCcDd
      </span>
      <span className={styles.name}>
        {paragraphOnly && '¶ '}
        {name}
      </span>
    </button>
  );
}

/** Home ▸ Styles: Word's gallery of quick styles, a row at a time, and all of them under More. */
export function StyleGallery() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const root = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(COLUMNS);
  const [row, setRow] = useState(0);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { styles: all, theme } = docAttrs(editor.doc);
  const used = shownStyles(usedStyles(editor.doc));
  const list = quickStyles(all, used);
  const current = currentStyle(editor);
  const rows = Math.max(1, Math.ceil(list.length / columns));
  const top = Math.min(row, rows - 1);

  useLayoutEffect(() => {
    const ribbon = scroller(root.current);
    if (!ribbon || !strip.current) return;
    const shown = strip.current;
    // It fires once as it starts observing, then on every resize of the ribbon.
    const observer = new ResizeObserver(() => setColumns(fitColumns(shown, ribbon)));
    observer.observe(ribbon);
    return () => observer.disconnect();
  }, []);

  const apply = (id: string) => {
    setAnchor(null);
    run(applyStyle(id));
  };
  const menu = (style: StyleDef): MenuEntry[] => [
    {
      label: `Update ${displayName(style)} to Match Selection`,
      onSelect: () => {
        setAnchor(null);
        run(updateToMatch(style.id));
      },
    },
    {
      label: 'Modify…',
      onSelect: () => {
        setAnchor(null);
        run(openDialog(STYLE_DIALOG, style.id), false);
      },
    },
    ...instanceEntries(editor, style.id, run),
    {
      label: 'Rename…',
      onSelect: () => {
        setAnchor(null);
        run(openDialog(RENAME_STYLE_DIALOG, style.id), false);
      },
    },
    {
      label: 'Remove from Style Gallery',
      onSelect: () => run(setInGallery(style.id, false)),
    },
  ];
  const tiles = (shown: StyleDef[]) =>
    shown.map((style) => (
      <Tile
        key={style.id}
        all={all}
        style={style}
        current={style.id === current}
        onApply={apply}
        menu={menu}
      />
    ));

  return (
    <div ref={root} className={styles.gallery} style={themeVars(theme)}>
      <div ref={strip} className={styles.strip} role="group" aria-label="Styles">
        {tiles(list.slice(top * columns, (top + 1) * columns))}
      </div>
      <div className={styles.scroll}>
        <button
          type="button"
          aria-label="Row Up"
          title="Row Up"
          disabled={top === 0}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setRow(top - 1)}
        >
          <ChevronUp size={10} />
        </button>
        <button
          type="button"
          aria-label="Row Down"
          title="Row Down"
          disabled={top >= rows - 1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setRow(top + 1)}
        >
          <ChevronDown size={10} />
        </button>
        <button
          type="button"
          className={styles.more}
          aria-label="More"
          aria-haspopup="dialog"
          aria-expanded={anchor !== null}
          title="More"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setAnchor((was) => (was ? null : root.current))}
        >
          <ChevronDown size={10} />
        </button>
      </div>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} label="Styles">
          <div className={styles.panel} style={themeVars(theme)}>
            <div className={styles.grid}>{tiles(list)}</div>
            <div className={styles.commands}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setAnchor(null);
                  run(openDialog(STYLE_DIALOG), false);
                }}
              >
                <SquarePlus size={16} />
                Create a Style
              </button>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setAnchor(null);
                  run(clearFormatting);
                }}
              >
                <RemoveFormatting size={16} />
                Clear Formatting
              </button>
            </div>
          </div>
        </Popover>
      )}
    </div>
  );
}
