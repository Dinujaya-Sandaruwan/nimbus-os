import { ALargeSmall, Palette, SwatchBook } from 'lucide-react';
import type { MouseEvent } from 'react';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { fontStack } from '../../shared/model/fonts';
import type { ThemeColors } from '../../shared/model/types';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import styles from './DesignTab.module.css';
import { COLOR_SCHEMES, colorSchemeOf, FONT_SCHEMES, fontSchemeOf, THEMES } from './schemes';
import { applyTheme, applyThemeColors, applyThemeFonts } from './theme';

const ACCENTS = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'] as const;
/** The colours Word shows for a scheme: the two text-and-background colours, then the accents. */
const SHOWN = ['dk2', 'lt2', ...ACCENTS] as const;

const keep = (event: MouseEvent) => event.preventDefault();

function Swatches({ colors }: { colors: ThemeColors }) {
  return (
    <span className={styles.swatches}>
      {SHOWN.map((slot) => (
        <span key={slot} style={{ background: colors[slot] }} />
      ))}
    </span>
  );
}

/** Design ▸ Themes: Word's themes, each a tile of its heading font and accent colours. */
export function ThemesButton() {
  const run = useWriter((state) => state.run);
  const current = useWriter((state) => docAttrs(activeEditor(state).doc).theme);
  return (
    <RibbonButton
      label="Themes"
      size="large"
      icon={<SwatchBook size={26} />}
      tip="Change the overall design of the entire document, including colors, fonts and effects."
      panel={(close) => (
        <div>
          <div className={styles.heading}>Office</div>
          <div className={styles.themes}>
            {THEMES.map((theme) => (
              <button
                key={theme.name}
                type="button"
                className={styles.theme}
                aria-pressed={theme.name === current.name}
                onMouseDown={keep}
                onClick={() => {
                  close();
                  run(applyTheme(theme));
                }}
              >
                <span className={styles.sample}>
                  <span style={{ fontFamily: fontStack(theme.fonts.major) }}>Aa</span>
                  <span className={styles.bars}>
                    {ACCENTS.map((slot) => (
                      <span key={slot} style={{ background: theme.colors[slot] }} />
                    ))}
                  </span>
                </span>
                {theme.name}
              </button>
            ))}
          </div>
        </div>
      )}
    />
  );
}

/** Design ▸ Colors: the theme's colours swapped for another scheme's. */
export function ColorsButton() {
  const run = useWriter((state) => state.run);
  const current = useWriter((state) => colorSchemeOf(docAttrs(activeEditor(state).doc).theme));
  return (
    <RibbonButton
      label="Colors"
      size="large"
      icon={<Palette size={26} />}
      tip="Quickly change all the colors used in the document by picking a different color palette."
      panel={(close) => (
        <div className={styles.schemes} role="menu" aria-label="Colors">
          {COLOR_SCHEMES.map((scheme) => (
            <button
              key={scheme.name}
              type="button"
              role="menuitemradio"
              aria-checked={scheme === current}
              className={styles.scheme}
              onMouseDown={keep}
              onClick={() => {
                close();
                run(applyThemeColors(scheme.colors));
              }}
            >
              <Swatches colors={scheme.colors} />
              {scheme.name}
            </button>
          ))}
        </div>
      )}
    />
  );
}

/** Design ▸ Fonts: the theme's heading and body fonts swapped for another pair. */
export function FontsButton() {
  const run = useWriter((state) => state.run);
  const current = useWriter((state) => fontSchemeOf(docAttrs(activeEditor(state).doc).theme));
  return (
    <RibbonButton
      label="Fonts"
      size="large"
      icon={<ALargeSmall size={26} />}
      tip="Quickly change the text in the document by choosing a new set of fonts."
      panel={(close) => (
        <div className={styles.schemes} role="menu" aria-label="Fonts">
          {FONT_SCHEMES.map((scheme) => (
            <button
              key={scheme.name}
              type="button"
              role="menuitemradio"
              aria-checked={scheme === current}
              className={styles.scheme}
              onMouseDown={keep}
              onClick={() => {
                close();
                run(applyThemeFonts(scheme.major, scheme.minor));
              }}
            >
              <span className={styles.fontSample}>
                <span style={{ fontFamily: fontStack(scheme.major) }}>A</span>
                <span style={{ fontFamily: fontStack(scheme.minor) }}>a</span>
              </span>
              <span className={styles.fontNames}>
                <span className={styles.name}>{scheme.name}</span>
                <span style={{ fontFamily: fontStack(scheme.major) }}>{scheme.major}</span>
                <span style={{ fontFamily: fontStack(scheme.minor) }}>{scheme.minor}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    />
  );
}
