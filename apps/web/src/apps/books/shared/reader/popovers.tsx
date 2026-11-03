/** Floating controls both readers share: the selection bar, note editor and theme row. */
import { Clipboard, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { usePrefs } from '../prefs';
import styles from '../panels.module.css';
import { HIGHLIGHT_HEX, THEME_CHOICES, THEMES, type ThemePref } from '../themes';
import { HIGHLIGHT_COLORS, type HighlightColor } from '../types';

export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const BAR_HALF = 136;
const BAR_HEIGHT = 44;

/** Keeps a popover around a rectangle within the stage: above it if it fits. */
function placeAround(rect: StageRect, stage: { width: number }): { left: number; top: number } {
  const center = rect.left + rect.width / 2;
  const left = Math.max(BAR_HALF + 6, Math.min(stage.width - BAR_HALF - 6, center));
  const above = rect.top - BAR_HEIGHT - 6;
  return { left, top: above >= 56 ? above : rect.top + rect.height + 8 };
}

export function SelectionBar({
  rect,
  stageWidth,
  color,
  onColor,
  onNote,
  onCopy,
  onRemove,
}: {
  rect: StageRect;
  stageWidth: number;
  color?: HighlightColor;
  onColor: (color: HighlightColor) => void;
  onNote: () => void;
  onCopy: () => void;
  onRemove?: () => void;
}) {
  const place = placeAround(rect, { width: stageWidth });
  return (
    <div
      className={`${styles.popover} ${styles.selectionBar}`}
      style={{ left: place.left, top: place.top, transform: 'translateX(-50%)' }}
      role="toolbar"
      aria-label="Selected text"
      onPointerDown={(event) => {
        // Keeps the text selected in the frame.
        event.preventDefault();
      }}
    >
      {HIGHLIGHT_COLORS.map((name) => (
        <button
          key={name}
          type="button"
          className={styles.colorDot}
          style={{ backgroundColor: HIGHLIGHT_HEX[name] }}
          data-on={name === color || undefined}
          aria-label={`Highlight ${name}`}
          title={`Highlight ${name}`}
          onClick={() => {
            onColor(name);
          }}
        />
      ))}
      <span className={styles.barDivider} />
      <button type="button" className={styles.barButton} onClick={onNote}>
        <Pencil size={13} />
        Note
      </button>
      <button type="button" className={styles.barButton} aria-label="Copy" title="Copy" onClick={onCopy}>
        <Clipboard size={13} />
      </button>
      {onRemove && (
        <button
          type="button"
          className={styles.barButton}
          aria-label="Delete highlight"
          title="Delete highlight"
          onClick={onRemove}
        >
          <Trash2 size={13} />
        </button>
      )}
    </div>
  );
}

export function NoteEditor({
  rect,
  stageWidth,
  initial,
  onSave,
  onCancel,
}: {
  rect: StageRect;
  stageWidth: number;
  initial: string;
  onSave: (note: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    area.current?.focus();
  }, []);
  const left = Math.max(8, Math.min(stageWidth - 288, rect.left + rect.width / 2 - 140));
  const top = Math.max(60, rect.top + rect.height + 8);
  return (
    <div className={`${styles.popover} ${styles.noteEditor}`} style={{ left, top }}>
      <textarea
        ref={area}
        value={text}
        placeholder="Add a note"
        aria-label="Note"
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') onCancel();
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) onSave(text);
        }}
      />
      <div className={styles.noteEditorActions}>
        <button type="button" className={styles.quiet} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={styles.primary}
          onClick={() => {
            onSave(text);
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}

export function ThemeRow() {
  const pref = usePrefs((state) => state.theme);
  const set = usePrefs((state) => state.set);
  return (
    <div className={styles.themeRow} role="radiogroup" aria-label="Theme">
      {THEME_CHOICES.map((choice: { value: ThemePref; label: string }) => {
        const theme = choice.value === 'system' ? null : THEMES[choice.value];
        return (
          <button
            key={choice.value}
            type="button"
            role="radio"
            className={styles.themeSwatch}
            aria-checked={pref === choice.value}
            onClick={() => {
              set({ theme: choice.value });
            }}
          >
            <span
              style={
                theme
                  ? { background: theme.background, color: theme.text }
                  : {
                      background: `linear-gradient(135deg, ${THEMES.light.background} 50%, ${THEMES.dark.background} 50%)`,
                      color: '#808080',
                    }
              }
            >
              Aa
            </span>
            <span>{choice.label}</span>
          </button>
        );
      })}
    </div>
  );
}
