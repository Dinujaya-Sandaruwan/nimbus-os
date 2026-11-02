/** The fill choices shared by the Format and Format Background panes. */
import { ImagePlus } from 'lucide-react';

import { ColorField, Radio, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';
import { fs } from '@/system/fs';

import { newId } from '../model/ids';
import type { Fill } from '../model/types';
import { usePalette } from '../store/hooks';
import { choosePicture, readPicture } from '../store/pictures';
import { useSlidesApi } from '../store/store';

import styles from './FillEditor.module.css';
import { Spinner } from './Spinner';
import { usePending } from './usePending';

const noColor = { label: 'None', value: 'none' };

const solidColor = (color: string): Fill =>
  color === 'none' ? { type: 'none' } : { type: 'solid', color };

export function FillEditor({
  fill,
  onChange,
  windowId,
  allowNone = true,
}: {
  fill: Fill | undefined;
  onChange: (fill: Fill) => void;
  windowId: string;
  allowNone?: boolean;
}) {
  const store = useSlidesApi();
  const palette = usePalette();
  const picking = usePending();
  const group = `fill-${windowId}`;
  const kind = fill?.type ?? 'none';
  const firstStop = fill?.type === 'gradient' ? fill.stops[0]?.color : undefined;
  const lastStop = fill?.type === 'gradient' ? fill.stops[fill.stops.length - 1]?.color : undefined;

  const gradient = (from: string, to: string, angle: number, radial: boolean): Fill => ({
    type: 'gradient',
    stops: [
      { pos: 0, color: from },
      { pos: 1, color: to },
    ],
    angle,
    ...(radial ? { radial } : {}),
  });

  const pickPicture = () => {
    picking.run(async () => {
      const path = await choosePicture(windowId, fs.home());
      if (!path) return;
      try {
        const bytes = await fs.read(path);
        const picture = await readPicture(bytes, path);
        const media = newId('media');
        store.getState().commit(
          (deck) => ({
            ...deck,
            media: {
              ...deck.media,
              [media]: { id: media, mime: picture.mime, ext: picture.ext, bytes: picture.bytes },
            },
          }),
          'Picture Fill',
          'picture-fill',
        );
        onChange({ type: 'picture', media });
      } catch {
        store.getState().set({ notice: "That file couldn't be read as a picture." });
      }
    });
  };

  return (
    <div className={styles.editor}>
      {allowNone && (
        <Radio
          label="No fill"
          name={group}
          checked={kind === 'none'}
          onChange={() => onChange({ type: 'none' })}
        />
      )}
      <Radio
        label="Solid fill"
        name={group}
        checked={kind === 'solid'}
        onChange={() => onChange({ type: 'solid', color: 'accent1' })}
      />
      <Radio
        label="Gradient fill"
        name={group}
        checked={kind === 'gradient'}
        onChange={() => onChange(gradient('accent1', 'accent1+60', 90, false))}
      />
      <Radio
        label="Picture fill"
        name={group}
        checked={kind === 'picture'}
        onChange={pickPicture}
      />
      {fill?.type === 'solid' && (
        <>
          <ColorField
            label="Color"
            value={fill.color}
            theme={palette}
            none={noColor}
            onChange={(color) => onChange(solidColor(color))}
          />
          <SpinField
            label="Transparency"
            value={Math.round((1 - (fill.alpha ?? 1)) * 100)}
            format={(value) => `${value}%`}
            parse={(text) => {
              const value = Number.parseFloat(text);
              return Number.isFinite(value) ? value : null;
            }}
            step={5}
            min={0}
            max={100}
            onChange={(value) => onChange({ ...fill, alpha: 1 - value / 100 })}
          />
        </>
      )}
      {fill?.type === 'gradient' && (
        <>
          <ColorField
            label="From"
            value={firstStop}
            theme={palette}
            none={noColor}
            onChange={(color) =>
              onChange(
                gradient(
                  color === 'none' ? 'background1' : color,
                  lastStop ?? 'background1',
                  fill.angle,
                  fill.radial === true,
                ),
              )
            }
          />
          <ColorField
            label="To"
            value={lastStop}
            theme={palette}
            none={noColor}
            onChange={(color) =>
              onChange(
                gradient(
                  firstStop ?? 'background1',
                  color === 'none' ? 'background1' : color,
                  fill.angle,
                  fill.radial === true,
                ),
              )
            }
          />
          <Select
            label="Type"
            value={fill.radial ? 'radial' : 'linear'}
            options={[
              ['linear', 'Linear'],
              ['radial', 'Radial'],
            ]}
            onChange={(value) =>
              onChange({ ...fill, ...(value === 'radial' ? { radial: true } : { radial: false }) })
            }
          />
          {!fill.radial && (
            <SpinField
              label="Angle"
              value={fill.angle}
              format={(value) => `${value}°`}
              parse={(text) => {
                const value = Number.parseFloat(text);
                return Number.isFinite(value) ? value : null;
              }}
              step={15}
              min={0}
              max={359}
              onChange={(angle) => onChange({ ...fill, angle })}
            />
          )}
        </>
      )}
      {fill?.type === 'picture' && (
        <button type="button" className={styles.pick} disabled={picking.busy} onClick={pickPicture}>
          {picking.spinning ? <Spinner size={14} label="Reading" /> : <ImagePlus size={14} />}
          Change Picture…
        </button>
      )}
    </div>
  );
}
