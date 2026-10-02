import temml from 'temml';

/**
 * Equations, kept in LaTeX, the linear format Word types equations in, and
 * drawn as MathML, which the browser lays out itself as Word's Professional
 * view does.
 */

/** What Word shows in an equation with nothing in it yet. */
export const EQUATION_PLACEHOLDER = 'Type equation here.';

/**
 * MathML for an equation. Mistakes are drawn in place, in red, rather than
 * thrown, so a half-typed equation still shows. The LaTeX travels inside
 * as an annotation, so pasted MathML can be read back.
 */
export function mathMarkup(latex: string, display = false): string {
  try {
    return temml.renderToString(latex, {
      displayMode: display,
      throwOnError: false,
      annotate: true,
    });
  } catch {
    // Some unfinished input, as a trailing ^, trips temml up outright.
    const text = document.createElement('mtext');
    text.textContent = latex;
    return `<math><mtext mathcolor="#b22222">${text.innerHTML}</mtext></math>`;
  }
}

/** The LaTeX a MathML element carries, from Writer or any other program, or null. */
export function mathLatex(math: Element): string | null {
  const annotation = math.querySelector('annotation[encoding="application/x-tex"]');
  return annotation?.textContent ?? math.getAttribute('alttext');
}
