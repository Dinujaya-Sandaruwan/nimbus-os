import type katex from 'katex';

import { cleanDrawing, DrawingCache, messageOf, type Drawing } from './drawing';

const MOST_KEPT = 500;
const cache = new DrawingCache(MOST_KEPT);

let loading: Promise<typeof katex> | null = null;

/** KaTeX and its stylesheet arrive only once a note has math, so opening a note pays nothing. */
function loadKatex() {
  loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')])
    .then(([module]) => module.default)
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

const keyOf = (text: string, display: boolean) => `${display ? 'block' : 'line'}:${text}`;

/** The formula if it's been drawn already, so it can go straight in with no flash of source. */
export function mathDrawn(text: string, display: boolean): Drawing | null {
  return cache.peek(keyOf(text, display));
}

/** KaTeX's words, without the stretch of the formula it goes on to quote. */
function plainMathError(message: string) {
  const words = message
    .replace(/^KaTeX parse error: /, '')
    .replace(/̲/g, '')
    .replace(/^(.*?(?: at position \d+| at end of input)):[\s\S]*$/, '$1');
  return /[.!?]$/.test(words) ? words : `${words}.`;
}

/** Draws a formula. \href and the like need \`trust\`, which stays off for what's in a note. */
export function drawMath(text: string, display: boolean): Promise<Drawing> {
  return cache.get(keyOf(text, display), async () => {
    const { renderToString } = await loadKatex();
    try {
      const html = renderToString(text, {
        displayMode: display,
        throwOnError: true,
        trust: false,
        strict: 'ignore',
      });
      return { html: cleanDrawing(html) };
    } catch (error) {
      return { error: plainMathError(messageOf(error)) };
    }
  });
}
