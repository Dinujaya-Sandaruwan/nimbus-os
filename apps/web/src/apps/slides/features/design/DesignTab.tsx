/** The Design tab: the deck's theme, its colours and fonts, slide size and background. */
import { Fullscreen, PaintRoller, Palette, Type } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { masterOf } from '../../shared/model/resolve';
import {
  applyThemeDef,
  COLOR_SETS,
  FONT_SETS,
  THEMES,
  withTheme,
  type ThemeDef,
} from '../../shared/model/themes';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';
import { GalleryTile, RibbonStrip } from '../../shared/ui/Gallery';

import { resizeDeck } from './deckSize';
import styles from './Design.module.css';

const WIDE = { w: 960, h: 540 };
const STANDARD = { w: 720, h: 540 };

function ThemePicture({ def }: { def: ThemeDef }) {
  const { colors, fonts } = def.theme;
  const dark = def.clrMap?.bg1 === 'dk1';
  const paper = def.bg?.type === 'solid' && def.bg.color.startsWith('#') ? def.bg.color : null;
  const background = paper ?? (dark ? colors.dk1 : colors.lt1);
  return (
    <span
      className={styles.theme}
      style={{
        background,
        color: dark ? colors.lt1 : colors.dk1,
        fontFamily: `'${fonts.major}', sans-serif`,
      }}
    >
      Aa
      <span className={styles.themeBars}>
        {[colors.accent1, colors.accent2, colors.accent3, colors.accent4].map((color, index) => (
          <i key={index} style={{ background: color }} />
        ))}
      </span>
    </span>
  );
}

export function DesignTab() {
  const store = useSlidesApi();
  const masterId = useSlides((state) => masterOf(state.deck, currentSurface(state)).id);
  const masterName = useSlides((state) => masterOf(state.deck, currentSurface(state)).name);
  const size = useSlides((state) => state.deck.size);
  const pane = useSlides((state) => state.pane);
  const resize = (next: { w: number; h: number }) =>
    store.getState().commit((deck) => resizeDeck(deck, next), 'Slide Size');
  return (
    <>
      <RibbonGroup label="Themes">
        <RibbonStrip label="Themes">
          {THEMES.map((def) => (
            <GalleryTile
              key={def.id}
              label={def.name}
              selected={def.name === masterName}
              onClick={() =>
                store.getState().commit((deck) => applyThemeDef(deck, def, masterId), 'Theme')
              }
            >
              <ThemePicture def={def} />
            </GalleryTile>
          ))}
        </RibbonStrip>
      </RibbonGroup>
      <RibbonGroup label="Variants">
        <RibbonButton
          label="Colors"
          size="large"
          icon={<Palette size={24} />}
          tip="Use another set of colours with this theme."
          menu={() =>
            COLOR_SETS.map(({ name, colors }): MenuEntry => ({
              label: name,
              onSelect: () =>
                store
                  .getState()
                  .commit(
                    (deck) => withTheme(deck, masterId, (theme) => ({ ...theme, colors })),
                    'Theme Colors',
                  ),
            }))
          }
        />
        <RibbonButton
          label="Fonts"
          size="large"
          icon={<Type size={24} />}
          tip="Use another pair of heading and body fonts with this theme."
          menu={() =>
            FONT_SETS.map(({ name, major, minor }): MenuEntry => ({
              label: `${name} (${major}, ${minor})`,
              onSelect: () =>
                store.getState().commit(
                  (deck) =>
                    withTheme(deck, masterId, (theme) => ({
                      ...theme,
                      fonts: { ...theme.fonts, major, minor },
                    })),
                  'Theme Fonts',
                ),
            }))
          }
        />
      </RibbonGroup>
      <RibbonGroup label="Customize">
        <RibbonButton
          label="Slide Size"
          size="large"
          icon={<Fullscreen size={24} />}
          menu={() => [
            {
              label: 'Standard (4:3)',
              checked: size.w === STANDARD.w && size.h === STANDARD.h,
              onSelect: () => resize(STANDARD),
            },
            {
              label: 'Widescreen (16:9)',
              checked: size.w === WIDE.w && size.h === WIDE.h,
              onSelect: () => resize(WIDE),
            },
            { type: 'separator' },
            {
              label: 'Custom Slide Size…',
              onSelect: () => store.getState().set({ dialog: 'slideSize' }),
            },
          ]}
        />
        <RibbonButton
          label="Format Background"
          size="large"
          icon={<PaintRoller size={24} />}
          pressed={pane === 'background'}
          onClick={() =>
            store.getState().set({ pane: pane === 'background' ? null : 'background' })
          }
        />
      </RibbonGroup>
    </>
  );
}
