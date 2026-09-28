/**
 * The metric-compatible faces Writer substitutes for Word's usual fonts.
 * Each covers several scripts; the browser downloads only the ranges a
 * document uses.
 */
import '@fontsource/carlito/400.css';
import '@fontsource/carlito/400-italic.css';
import '@fontsource/carlito/700.css';
import '@fontsource/carlito/700-italic.css';
import '@fontsource/caladea/400.css';
import '@fontsource/caladea/400-italic.css';
import '@fontsource/caladea/700.css';
import '@fontsource/caladea/700-italic.css';
import '@fontsource/tinos/400.css';
import '@fontsource/tinos/400-italic.css';
import '@fontsource/tinos/700.css';
import '@fontsource/tinos/700-italic.css';
import '@fontsource/arimo/400.css';
import '@fontsource/arimo/400-italic.css';
import '@fontsource/arimo/700.css';
import '@fontsource/arimo/700-italic.css';
import '@fontsource/cousine/400.css';
import '@fontsource/cousine/400-italic.css';
import '@fontsource/cousine/700.css';
import '@fontsource/cousine/700-italic.css';
import stixMath from '@fontsource/stix-two-math/files/stix-two-math-latin-400-normal.woff2?url';

/**
 * Equations' face where Cambria Math isn't installed. Fontsource's own
 * rule limits it to Latin, though the file holds every math glyph and the
 * MATH table MathML stretches brackets and roots by, so it is declared
 * again for all of them.
 */
if (typeof FontFace !== 'undefined') {
  document.fonts.add(new FontFace('Writer Math', `url(${stixMath}) format('woff2')`));
}
