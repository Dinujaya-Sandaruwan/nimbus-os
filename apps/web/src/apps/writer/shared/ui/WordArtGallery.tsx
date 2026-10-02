import { runDeclarations } from '../model/css';
import { WORD_ART, type WordArtStyle } from '../model/textEffects';

import { declarationsStyle } from './declarations';
import styles from './WordArtGallery.module.css';

/**
 * Word's WordArt styles as a grid of letters drawn in each, for Insert ▸
 * WordArt and Text Effects: an A on white, as Word previews them.
 */
export function WordArtGallery({
  current,
  onPick,
}: {
  current?: WordArtStyle;
  onPick: (style: WordArtStyle) => void;
}) {
  return (
    <div className={styles.gallery} role="group" aria-label="WordArt styles">
      {WORD_ART.map((style) => (
        <button
          key={style.label}
          type="button"
          className={styles.style}
          aria-label={style.label}
          aria-pressed={current ? current === style : undefined}
          title={style.label}
          style={declarationsStyle(runDeclarations(style.run))}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(style)}
        >
          A
        </button>
      ))}
    </div>
  );
}
