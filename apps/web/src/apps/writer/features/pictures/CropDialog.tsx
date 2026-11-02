import { useEffect, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { SpinField } from '@/components/office/SpinField';

import { activeEditor, useWriter } from '../../shared/editor/store';
import type { PictureAttrs, PictureCrop } from '../../shared/model/picture';

import styles from './Pictures.module.css';
import { cropPicture, pictureAt } from './pictureCommands';

export const CROP_DIALOG = 'picture-crop';

const SIDES: readonly { side: keyof PictureCrop; label: string }[] = [
  { side: 'top', label: 'Top' },
  { side: 'bottom', label: 'Bottom' },
  { side: 'left', label: 'Left' },
  { side: 'right', label: 'Right' },
];
/** The most one side can lose, so something's always left between two. */
const MAX_CROP = 95;
const PREVIEW = 180;
const NONE: PictureCrop = { top: 0, right: 0, bottom: 0, left: 0 };

/** Each side's percentage, kept from meeting the side opposite. */
function fitted(crop: PictureCrop, side: keyof PictureCrop, percent: number): PictureCrop {
  const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
  const room = 0.95 - crop[opposite[side]];
  return { ...crop, [side]: Math.max(0, Math.min(room, percent / 100)) };
}

/**
 * Picture Format ▸ Crop: how much to cut from each side, with the whole
 * picture shown dimmed under what will stay.
 */
export function CropDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const picture = useWriter(
    (state) => pictureAt(activeEditor(state))?.node.attrs as PictureAttrs | undefined,
  );
  const [crop, setCrop] = useState<PictureCrop>(picture?.crop ?? NONE);
  const [aspect] = useState(() => {
    if (!picture?.width || !picture.height) return 1;
    const was = picture.crop ?? NONE;
    return (picture.width / (1 - was.left - was.right)) / (picture.height / (1 - was.top - was.bottom));
  });

  useEffect(() => {
    if (!picture) onClose();
  }, [picture, onClose]);
  if (!picture) return null;

  const wide = aspect >= 1;
  const shown = {
    width: wide ? PREVIEW : PREVIEW * aspect,
    height: wide ? PREVIEW / aspect : PREVIEW,
  };

  return (
    <Dialog
      title="Crop"
      width={400}
      onCancel={onClose}
      onOk={() => {
        run(cropPicture(crop));
        onClose();
      }}
    >
      <div className={styles.crop}>
        <div className={styles.preview} style={shown}>
          <img className={styles.previewWhole} src={picture.src} alt="" />
          <img
            className={styles.previewKept}
            src={picture.src}
            alt=""
            style={{
              clipPath: `inset(${String(crop.top * 100)}% ${String(crop.right * 100)}% ${String(crop.bottom * 100)}% ${String(crop.left * 100)}%)`,
            }}
          />
        </div>
        <div className={styles.cropFields}>
          {SIDES.map(({ side, label }) => (
            <SpinField
              key={side}
              label={label}
              value={Math.round(crop[side] * 100)}
              min={0}
              max={MAX_CROP}
              step={1}
              format={(value) => `${String(value)}%`}
              parse={(text) => {
                const value = Number.parseFloat(text);
                return Number.isFinite(value) ? value : null;
              }}
              onChange={(value) => setCrop(fitted(crop, side, value))}
            />
          ))}
        </div>
      </div>
    </Dialog>
  );
}
