import type { Mermaid } from 'mermaid';

import { diagramLook } from './diagramLook';
import { cleanDrawing, DrawingCache, messageOf, type Drawing } from './drawing';

const MOST_KEPT = 50;
const cache = new DrawingCache(MOST_KEPT);

let loading: Promise<Mermaid> | null = null;

/** Mermaid is large and arrives only once a note has a diagram near the screen. */
function loadMermaid() {
  loading ??= import('mermaid')
    .then((module) => module.default)
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

let queue: Promise<unknown> = Promise.resolve();

/** One at a time: the theme is set on Mermaid as a whole, and its drawing measures the page. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const turn = queue.then(job, job);
  queue = turn.catch(() => undefined);
  return turn;
}

const keyOf = (text: string, dark: boolean) => `${dark ? 'dark' : 'light'}:${text}`;

/** The diagram if it's been drawn already, so it's there at once when scrolled back to. */
export function diagramDrawn(text: string, dark: boolean): Drawing | null {
  return cache.peek(keyOf(text, dark));
}

/** Mermaid's parser lists every token it might have wanted; a person needs far less. */
function plainDiagramError(message: string) {
  const line = /\bline (\d+)/i.exec(message)?.[1];
  if (line) return `There’s a mistake on line ${line}.`;
  if (/no diagram type/i.test(message)) {
    return 'Its first line should say what kind it is, such as flowchart or pie.';
  }
  return 'Something in it isn’t written the way Mermaid expects.';
}

let nextId = 0;

/**
 * Draws a diagram for the desktop's light or dark. Strict means its labels can't hold markup or
 * click handlers; \`secure\` keeps a note's own %%{init}%% from changing that or adding styles.
 */
export function drawDiagram(text: string, dark: boolean): Promise<Drawing> {
  return cache.get(keyOf(text, dark), async () => {
    const mermaid = await loadMermaid();
    return inTurn(async () => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        suppressErrorRendering: true,
        ...diagramLook(dark),
        secure: [
          'secure',
          'securityLevel',
          'startOnLoad',
          'maxTextSize',
          'maxEdges',
          'suppressErrorRendering',
          'themeCSS',
        ],
      });
      const id = `vault-diagram-${String(++nextId)}`;
      try {
        await mermaid.parse(text);
        const { svg } = await mermaid.render(id, text);
        return { html: cleanDrawing(svg) };
      } catch (error) {
        const detail = messageOf(error);
        return { error: plainDiagramError(detail), detail };
      } finally {
        document.getElementById(`d${id}`)?.remove();
      }
    });
  });
}
