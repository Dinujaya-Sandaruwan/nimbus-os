/** Shape Format and Picture Format, which show while one's selected. */
import { Crop, ImageUp, PanelRight, RotateCcw, Scaling } from 'lucide-react';
import type { ReactNode } from 'react';

import { resolveColor } from '@/components/office/color';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import { fs } from '@/system/fs';

import { usePalette, useSelected } from '../../shared/store/hooks';
import { choosePicture, readPicture } from '../../shared/store/pictures';
import { useSlidesApi } from '../../shared/store/store';
import { setFill, patchLine } from '../../shared/store/style';
import { GalleryTile, RibbonStrip } from '../../shared/ui/Gallery';
import { newId } from '../../shared/model/ids';
import { Spinner } from '../../shared/ui/Spinner';
import { usePending } from '../../shared/ui/usePending';

import { ShapeEffectsButton, ShapeFillButton, ShapeOutlineButton } from './FormatButtons';
import { ACCENTS } from './looks';
import { SizeSpins } from './SizeSpins';

function PaneButton({ label }: { label: string }) {
  const store = useSlidesApi();
  return (
    <RibbonButton
      label={label}
      size="large"
      icon={<PanelRight size={24} />}
      tip="Open the pane with everything about how this looks."
      onClick={() => store.getState().set({ pane: 'format' })}
    />
  );
}

/** Solid and outlined looks in the theme's accents. */
function ShapeStyles() {
  const store = useSlidesApi();
  const palette = usePalette();
  return (
    <RibbonStrip label="Shape styles">
      {ACCENTS.map((accent, index) => {
        const color = resolveColor(accent, palette) ?? '#888888';
        return (
          <GalleryTile
            key={accent}
            label={`Accent ${index + 1}, filled`}
            onClick={() => {
              setFill(store, { type: 'solid', color: accent });
              patchLine(store, { fill: { type: 'solid', color: `${accent}-25` }, width: 1 });
            }}
          >
            <span
              style={{
                display: 'block',
                width: 26,
                height: 20,
                border: `1px solid ${color}`,
                borderRadius: 3,
                background: color,
              }}
            />
          </GalleryTile>
        );
      })}
      {ACCENTS.map((accent, index) => {
        const color = resolveColor(accent, palette) ?? '#888888';
        return (
          <GalleryTile
            key={`line-${accent}`}
            label={`Accent ${index + 1}, outlined`}
            onClick={() => {
              setFill(store, { type: 'solid', color: 'background1' });
              patchLine(store, { fill: { type: 'solid', color: accent }, width: 1.5 });
            }}
          >
            <span
              style={{
                display: 'block',
                width: 26,
                height: 20,
                border: `2px solid ${color}`,
                borderRadius: 3,
              }}
            />
          </GalleryTile>
        );
      })}
    </RibbonStrip>
  );
}

export function ShapeFormatTab({ arrange, insert }: { arrange: ReactNode; insert: ReactNode }) {
  return (
    <>
      <RibbonGroup label="Insert Shapes">{insert}</RibbonGroup>
      <RibbonGroup label="Shape Styles">
        <ShapeStyles />
        <Rows>
          <ShapeFillButton />
          <ShapeOutlineButton />
          <ShapeEffectsButton />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Arrange">{arrange}</RibbonGroup>
      <RibbonGroup label="Size">
        <SizeSpins />
        <PaneButton label="Format Pane" />
      </RibbonGroup>
    </>
  );
}

export function PictureFormatTab({ windowId, arrange }: { windowId: string; arrange: ReactNode }) {
  const store = useSlidesApi();
  const selected = useSelected();
  const [first] = selected;
  const swapping = usePending();
  const picture = first?.kind === 'picture' ? first : null;
  if (!picture) return null;
  return (
    <>
      <RibbonGroup label="Adjust">
        <RibbonButton
          label="Change Picture"
          size="large"
          icon={swapping.spinning ? <Spinner size={24} label="Reading" /> : <ImageUp size={24} />}
          disabled={swapping.busy}
          tip="Swap in another picture, keeping this one's place."
          onClick={() => {
            swapping.run(async () => {
              const path = await choosePicture(windowId, fs.home());
              if (!path) return;
              try {
                const read = await readPicture(await fs.read(path), path);
                const media = newId('media');
                store.getState().commit(
                  (deck) => ({
                    ...deck,
                    media: {
                      ...deck.media,
                      [media]: { id: media, mime: read.mime, ext: read.ext, bytes: read.bytes },
                    },
                  }),
                  'Change Picture',
                  'change-picture',
                );
                store.getState().updateElements(
                  [picture.id],
                  (element) => {
                    if (element.kind !== 'picture') return element;
                    const { crop: _crop, ...rest } = element;
                    const h = element.w * (read.natural.h / read.natural.w);
                    return { ...rest, media, h };
                  },
                  'Change Picture',
                  'change-picture',
                );
              } catch {
                store.getState().set({ notice: "That file couldn't be read as a picture." });
              }
            });
          }}
        />
        <RibbonButton
          label="Reset Picture"
          size="large"
          icon={<RotateCcw size={24} />}
          tip="Take off the crop, outline and shadow."
          onClick={() =>
            store.getState().updateElements(
              [picture.id],
              (element) => {
                if (element.kind !== 'picture') return element;
                const { crop: _c, line: _l, shadow: _s, ...rest } = element;
                return rest;
              },
              'Reset Picture',
            )
          }
        />
      </RibbonGroup>
      <RibbonGroup label="Picture Styles">
        <Rows>
          <ShapeOutlineButton />
          <ShapeEffectsButton />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Arrange">{arrange}</RibbonGroup>
      <RibbonGroup label="Size">
        <RibbonButton
          label="Crop"
          size="large"
          icon={<Crop size={24} />}
          tip="Drag the picture's edges in, then press Enter."
          onClick={() => store.getState().set({ crop: { id: picture.id } })}
        />
        <SizeSpins />
        <RibbonButton
          label="Fit to Slide"
          size="large"
          icon={<Scaling size={24} />}
          tip="Make the picture as big as the slide allows."
          onClick={() => {
            const { size } = store.getState().deck;
            const scale = Math.min(size.w / picture.w, size.h / picture.h);
            const w = picture.w * scale;
            const h = picture.h * scale;
            store.getState().updateElements(
              [picture.id],
              (element) => ({
                ...element,
                x: (size.w - w) / 2,
                y: (size.h - h) / 2,
                w,
                h,
              }),
              'Fit to Slide',
            );
          }}
        />
        <PaneButton label="Format Pane" />
      </RibbonGroup>
    </>
  );
}
