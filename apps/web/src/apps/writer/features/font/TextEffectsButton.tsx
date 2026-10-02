import { ChevronRight, Sparkles } from 'lucide-react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { RibbonButton } from '@/components/office/RibbonButton';
import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { setRun } from '../../shared/editor/format';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import {
  GLOW_COLORS,
  GLOW_SIZES,
  glowOf,
  SHADOWS,
  WORD_ART,
  wordArtPatch,
} from '../../shared/model/textEffects';
import type { RunProps } from '../../shared/model/types';
import { LINE_WEIGHTS, weightLabel } from '../../shared/model/units';
import { WordArtGallery } from '../../shared/ui/WordArtGallery';

import styles from './TextEffects.module.css';

/** The colours Text Outline offers: the theme's text, background and accents. */
const OUTLINE_COLORS = ['text1', 'background1', ...GLOW_COLORS];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Home ▸ Font ▸ Text Effects and Typography: a WordArt style for the
 * selected text, or its outline, shadow and glow one at a time.
 */
export function TextEffectsButton({
  run: current,
  label,
}: {
  run: RunProps;
  /** Shape Format's shorter name, shown beside the button. */
  label?: string;
}) {
  const run = useWriter((state) => state.run);
  const { theme } = docAttrs(useWriter(activeEditor).doc);
  const swatch = (color: string) => (
    <span className={styles.swatch} style={{ background: resolveColor(color, theme) ?? '' }} />
  );
  const style = WORD_ART.find(
    (art) =>
      art.run.color === current.color &&
      same(art.run.textOutline, current.textOutline) &&
      same(art.run.shadow, current.shadow) &&
      same(art.run.glow, current.glow),
  );

  const outline = (): MenuEntry[] => [
    {
      label: 'No Outline',
      checked: !current.textOutline,
      onSelect: () => run(setRun({ textOutline: null })),
    },
    { type: 'header', label: 'Theme Colors' },
    ...OUTLINE_COLORS.map((color) => ({
      label: colorLabel(color),
      icon: swatch(color),
      checked: current.textOutline?.color === color,
      onSelect: () => run(setRun({ textOutline: { width: 0.75, ...current.textOutline, color } })),
    })),
    { type: 'separator' },
    {
      label: 'Weight',
      submenu: LINE_WEIGHTS.map((width) => ({
        label: weightLabel(width),
        checked: current.textOutline?.width === width,
        onSelect: () =>
          run(setRun({ textOutline: { color: 'text1', ...current.textOutline, width } })),
      })),
    },
  ];
  const shadow = (): MenuEntry[] => [
    {
      label: 'No Shadow',
      checked: !current.shadow,
      onSelect: () => run(setRun({ shadow: null })),
    },
    { type: 'header', label: 'Outer' },
    ...SHADOWS.map(({ label, shadow: value }) => ({
      label,
      checked: same(current.shadow, value),
      onSelect: () => run(setRun({ shadow: value })),
    })),
  ];
  const glow = (): MenuEntry[] => [
    { label: 'No Glow', checked: !current.glow, onSelect: () => run(setRun({ glow: null })) },
    { type: 'header', label: 'Glow Variations' },
    ...GLOW_SIZES.map((size) => ({
      label: `${size} pt`,
      checked: current.glow?.size === size,
      submenu: GLOW_COLORS.map((color) => ({
        label: colorLabel(color),
        icon: swatch(color),
        checked: same(current.glow, glowOf(color, size)),
        onSelect: () => run(setRun({ glow: glowOf(color, size) })),
      })),
    })),
  ];

  const effects: [string, () => MenuEntry[]][] = [
    ['Outline', outline],
    ['Shadow', shadow],
    ['Glow', glow],
  ];

  return (
    <RibbonButton
      label={label ?? 'Text Effects and Typography'}
      showLabel={label !== undefined}
      icon={<Sparkles size={16} />}
      tip="Add a visual effect to the selected text, such as a shadow or glow."
      panel={(close) => (
        <div className={styles.panel}>
          <WordArtGallery
            current={style}
            onPick={(art) => {
              close();
              run(setRun(wordArtPatch(art)));
            }}
          />
          <div className={styles.separator} />
          {effects.map(([label, entries]) => (
            <button
              key={label}
              type="button"
              className={styles.row}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                close();
                useContextMenu.getState().open({ x: rect.right, y: rect.top }, entries());
              }}
            >
              {label}
              <ChevronRight size={12} />
            </button>
          ))}
        </div>
      )}
    />
  );
}
