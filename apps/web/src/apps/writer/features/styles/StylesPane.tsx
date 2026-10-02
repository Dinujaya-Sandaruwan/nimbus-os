import { ChevronDown, SquarePlus } from 'lucide-react';
import { useState, type CSSProperties } from 'react';

import { Check } from '@/components/office/DialogFields';
import { TaskPane } from '@/components/office/TaskPane';
import { openContextMenu, useContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { clearFormatting } from '../../shared/editor/format';
import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import { runDeclarations, themeVars } from '../../shared/model/css';
import { docAttrs } from '../../shared/model/document';
import {
  displayName,
  resolveCharacterStyle,
  resolveParagraphStyle,
} from '../../shared/model/resolve';
import type { StyleDef, Styles, Theme } from '../../shared/model/types';
import { declarationsStyle } from '../../shared/ui/declarations';

import { applyStyle, currentStyle, shownStyles, usedStyles } from './apply';
import { describeDraft, draftOf, STYLE_DIALOG } from './define';
import { DELETE_STYLE_DIALOG } from './DeleteStyleDialog';
import { owner, setInGallery, updateToMatch } from './edit';
import { instanceEntries } from './instanceEntries';
import { kindMark, paneStyles } from './pane';
import styles from './StylesPane.module.css';

/** The largest size Show Preview draws a name at, so a title still fits its row. */
const PREVIEW_MAX = 16;

function previewStyle(all: Styles, style: StyleDef): CSSProperties {
  const run =
    style.type === 'character'
      ? { ...resolveParagraphStyle(all, 'Normal').run, ...resolveCharacterStyle(all, style.id) }
      : resolveParagraphStyle(all, style.id).run;
  return declarationsStyle(
    runDeclarations({ ...run, size: Math.min(run.size ?? 11, PREVIEW_MAX) }),
  );
}

/** What hovering an entry shows: the style's formatting, as Word's tip describes it. */
function tip(all: Styles, theme: Theme, style: StyleDef): string {
  const draft = draftOf(all, style.id);
  return [displayName(style), ...(draft ? describeDraft(all, theme, draft) : [])].join('\n');
}

/**
 * Word's Styles pane: every recommended style, the selection's marked,
 * applied by a click, with each one's menu on its arrow or a right-click.
 */
export function StylesPane({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [preview, setPreview] = useState(false);
  const [linked, setLinked] = useState(true);
  const { styles: all, theme } = docAttrs(editor.doc);
  const list = paneStyles(all, shownStyles(usedStyles(editor.doc)));
  const at = currentStyle(editor);
  const current = at ? owner(all, at)?.id : undefined;

  const menu = (style: StyleDef): MenuEntry[] => {
    const name = displayName(style);
    return [
      {
        label: `Update ${name} to Match Selection`,
        onSelect: () => run(updateToMatch(style.id)),
      },
      { label: 'Modify…', onSelect: () => run(openDialog(STYLE_DIALOG, style.id), false) },
      ...instanceEntries(editor, style.id, run),
      { type: 'separator' },
      ...(style.custom
        ? [
            {
              label: `Delete ${name}…`,
              onSelect: () => run(openDialog(DELETE_STYLE_DIALOG, style.id), false),
            },
          ]
        : []),
      style.quick
        ? { label: 'Remove from Style Gallery', onSelect: () => run(setInGallery(style.id, false)) }
        : { label: 'Add to Style Gallery', onSelect: () => run(setInGallery(style.id, true)) },
    ];
  };

  const footer = (
    <>
      <Check label="Show Preview" checked={preview} onChange={setPreview} />
      <Check label="Disable Linked Styles" checked={!linked} onChange={(off) => setLinked(!off)} />
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          aria-label="New Style"
          title="New Style"
          onClick={() => run(openDialog(STYLE_DIALOG), false)}
        >
          <SquarePlus size={16} />
        </button>
      </div>
    </>
  );

  return (
    <TaskPane title="Styles" onClose={onClose} footer={footer}>
      <div className={styles.list} role="group" aria-label="Styles" style={themeVars(theme)}>
        <div className={styles.entry}>
          <button
            type="button"
            className={styles.apply}
            title="Clear All"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => run(clearFormatting)}
          >
            <span className={styles.name}>Clear All</span>
          </button>
        </div>
        {list.map((style) => (
          <div
            key={style.id}
            className={styles.entry}
            data-current={style.id === current || undefined}
            onContextMenu={(event) => openContextMenu(event, menu(style))}
          >
            <button
              type="button"
              className={styles.apply}
              aria-pressed={style.id === current}
              title={tip(all, theme, style)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => run(applyStyle(style.id, linked))}
            >
              <span className={styles.name} style={preview ? previewStyle(all, style) : undefined}>
                {displayName(style)}
              </span>
              <span className={styles.kind} aria-hidden>
                {kindMark(style, linked)}
              </span>
            </button>
            <button
              type="button"
              className={styles.more}
              aria-label={`${displayName(style)} options`}
              aria-haspopup="menu"
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                useContextMenu.getState().open({ x: box.left, y: box.bottom }, menu(style));
              }}
            >
              <ChevronDown size={12} />
            </button>
          </div>
        ))}
      </div>
    </TaskPane>
  );
}
