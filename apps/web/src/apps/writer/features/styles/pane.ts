import { displayName } from '../../shared/model/resolve';
import type { StyleDef, Styles } from '../../shared/model/types';

/** The Styles pane's name in the store, which the Styles launcher toggles. */
export const STYLES_PANE = 'styles';

/** A linked paragraph style's character half, which Word lists under the paragraph style. */
export const isHalf = (styles: Styles, style: StyleDef) =>
  style.type === 'character' &&
  style.link !== undefined &&
  styles.byId[style.link]?.type === 'paragraph';

/**
 * The styles Word's pane recommends, in its order: those not hidden, those
 * hidden until used once they are, and every style the user made.
 */
export function paneStyles(styles: Styles, shown: ReadonlySet<string>): StyleDef[] {
  return Object.values(styles.byId)
    .filter(
      (style) =>
        (style.type === 'paragraph' || style.type === 'character') &&
        !isHalf(styles, style) &&
        (style.custom || (style.unhideWhenUsed ? shown.has(style.id) : !style.semiHidden)),
    )
    .sort(
      (a, b) =>
        (a.priority ?? 99) - (b.priority ?? 99) || displayName(a).localeCompare(displayName(b)),
    );
}

/** The mark at a pane entry's right: ¶ for a paragraph style, a for character, both when linked. */
export function kindMark(style: StyleDef, linked: boolean): string {
  if (style.type === 'character') return 'a';
  return style.link && linked ? '¶a' : '¶';
}
