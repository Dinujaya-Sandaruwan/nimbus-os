import { useId, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { notify } from '@/stores/notifications';
import { basename } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { readPicture } from '../../shared/editor/readPicture';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { FONTS } from '../../shared/model/fonts';
import type { Watermark } from '../../shared/model/types';
import { Dialog, DialogButton } from '../../shared/ui/Dialog';
import fieldStyles from '../../shared/ui/Dialog.module.css';
import { Check, ColorField, Field, Radio, Select } from '../../shared/ui/DialogFields';

import {
  setWatermark,
  WATERMARK_COLOR,
  WATERMARK_FONT,
  WATERMARK_SCALES,
  WATERMARK_SIZES,
  WATERMARK_TEXTS,
} from './watermark';
import styles from './WatermarkDialog.module.css';

type Kind = 'none' | 'picture' | 'text';

/** The Size and Scale boxes' first choice. */
const AUTO = 'auto';
/** The Color box's Automatic: Word's silver. */
const AUTOMATIC = 'auto';

/** Design ▸ Watermark ▸ Custom Watermark: Word's Printed Watermark dialog. */
export function WatermarkDialog({ onClose }: { onClose: () => void }) {
  const window = useWindow();
  const id = useId();
  const run = useWriter((state) => state.run);
  const { watermark: current, theme } = useWriter((state) => docAttrs(activeEditor(state).doc));
  const picture = current?.kind === 'picture' ? current : null;
  const text = current?.kind === 'text' ? current : null;

  const [kind, setKind] = useState<Kind>(current?.kind ?? 'none');
  const [src, setSrc] = useState(picture?.src);
  const [fileName, setFileName] = useState('');
  const [scale, setScale] = useState(picture?.scale);
  const [washout, setWashout] = useState(picture?.semitransparent ?? true);
  const [words, setWords] = useState(text?.text ?? 'ASAP');
  const [font, setFont] = useState(text?.font ?? WATERMARK_FONT);
  const [size, setSize] = useState(text?.size);
  const [color, setColor] = useState(
    !text?.color || text.color === WATERMARK_COLOR ? AUTOMATIC : text.color,
  );
  const [semitransparent, setSemitransparent] = useState(text?.semitransparent ?? true);
  const [diagonal, setDiagonal] = useState(text?.diagonal ?? true);

  const built = (): Watermark | null => {
    if (kind === 'picture')
      return {
        kind,
        ...(src ? { src } : {}),
        ...(scale ? { scale } : {}),
        diagonal: false,
        semitransparent: washout,
      };
    if (kind === 'text')
      return {
        kind,
        text: words,
        font,
        ...(size ? { size } : {}),
        color: color === AUTOMATIC ? WATERMARK_COLOR : color,
        diagonal,
        semitransparent,
      };
    return null;
  };

  // A picture watermark with no picture, or text with no words, leaves the page as it was.
  const apply = () => run(setWatermark(built()), false);
  const ok = () => {
    apply();
    onClose();
  };

  const selectPicture = async () => {
    const path = await showOpenDialog({
      windowId: window.id,
      title: 'Insert Picture',
      acceptLabel: 'Insert',
      accept: (entry) => typeOfEntry(entry).category === 'image',
    });
    if (!path) return;
    try {
      setSrc((await readPicture(path)).src);
      setFileName(basename(path));
      setKind('picture');
    } catch {
      notify({
        appId: 'writer',
        title: 'Writer can’t use this picture',
        body: 'The file couldn’t be read as a picture.',
      });
    }
  };

  const noPicture = kind !== 'picture';
  const noText = kind !== 'text';

  return (
    <Dialog
      title="Printed Watermark"
      width={440}
      onOk={ok}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton onClick={apply}>Apply</DialogButton>
          <DialogButton primary onClick={ok}>
            OK
          </DialogButton>
          <DialogButton onClick={onClose}>Cancel</DialogButton>
        </>
      }
    >
      <Radio
        label="No watermark"
        name={id}
        checked={kind === 'none'}
        onChange={() => setKind('none')}
      />
      <Radio
        label="Picture watermark"
        name={id}
        checked={kind === 'picture'}
        onChange={() => setKind('picture')}
      />
      <div className={styles.options}>
        <div className={styles.row}>
          <button
            type="button"
            className={fieldStyles.button}
            disabled={noPicture}
            onClick={() => void selectPicture()}
          >
            Select Picture…
          </button>
          <span className={styles.file}>{src ? fileName || 'Picture' : 'No picture'}</span>
        </div>
        <div className={styles.row}>
          <Select
            label="Scale:"
            value={scale ? String(scale) : AUTO}
            disabled={noPicture}
            options={[
              [AUTO, 'Auto'],
              ...WATERMARK_SCALES.map((value) => [String(value), `${value * 100}%`] as const),
            ]}
            onChange={(value) => setScale(value === AUTO ? undefined : Number(value))}
          />
          <Check label="Washout" checked={washout} disabled={noPicture} onChange={setWashout} />
        </div>
      </div>
      <Radio
        label="Text watermark"
        name={id}
        checked={kind === 'text'}
        onChange={() => setKind('text')}
      />
      <div className={styles.options}>
        <Field label="Text:" htmlFor={`${id}-text`}>
          <input
            id={`${id}-text`}
            className={fieldStyles.input}
            list={`${id}-texts`}
            value={words}
            disabled={noText}
            onChange={(event) => setWords(event.target.value)}
          />
          <datalist id={`${id}-texts`}>
            {WATERMARK_TEXTS.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </Field>
        <div className={styles.row}>
          <Select
            label="Font:"
            value={font}
            disabled={noText}
            options={FONTS.map(({ name }) => [name, name] as const)}
            onChange={setFont}
          />
          <Select
            label="Size:"
            value={size ? String(size) : AUTO}
            disabled={noText}
            options={[
              [AUTO, 'Auto'],
              ...WATERMARK_SIZES.map((value) => [String(value), String(value)] as const),
            ]}
            onChange={(value) => setSize(value === AUTO ? undefined : Number(value))}
          />
        </div>
        <div className={styles.row}>
          <ColorField
            label="Color:"
            value={color}
            theme={theme}
            none={{ label: 'Automatic', value: AUTOMATIC, swatch: WATERMARK_COLOR }}
            disabled={noText}
            onChange={setColor}
          />
          <Check
            label="Semitransparent"
            checked={semitransparent}
            disabled={noText}
            onChange={setSemitransparent}
          />
        </div>
        <div className={styles.layout} role="group" aria-label="Layout">
          <span className={fieldStyles.fieldLabel}>Layout:</span>
          <Radio
            label="Diagonal"
            name={`${id}-layout`}
            checked={diagonal}
            disabled={noText}
            onChange={() => setDiagonal(true)}
          />
          <Radio
            label="Horizontal"
            name={`${id}-layout`}
            checked={!diagonal}
            disabled={noText}
            onChange={() => setDiagonal(false)}
          />
        </div>
      </div>
    </Dialog>
  );
}
