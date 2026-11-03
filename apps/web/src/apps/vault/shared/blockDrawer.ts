import type { Frontmatter, PropertyValue } from './markdown/frontmatter';
import type { NotePreviews } from './preview';

/** What a part of a note needs from around it, and may have changed since it was drawn. */
export interface DrawnContext {
  listed: boolean;
  previews: NotePreviews | null;
  scroller: HTMLElement | null;
  footnotes: ReadonlyMap<string, number>;
}

export type DrawnPart =
  | {
      kind: 'blocks';
      /** The Markdown to draw, on its own. */
      source: string;
      /** Tick a box, by its line in `source`. */
      onToggleTask: (line: number) => void;
    }
  | {
      kind: 'properties';
      frontmatter: Frontmatter;
      /** Sets a value, by the property's place in the frontmatter. */
      onChange: (index: number, value: PropertyValue) => void;
    };

export interface Drawn {
  update(part: DrawnPart, context: DrawnContext): void;
  destroy(): void;
}

/**
 * Draws part of a note just as the reader does, into an element of the editor's. It lives
 * here so the editor can be handed the reader's drawing without importing the reader.
 */
export type BlockDrawer = (host: HTMLElement, part: DrawnPart, context: DrawnContext) => Drawn;
