import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Crop,
  FileImage,
  ImageOff,
  LoaderCircle,
  MessageSquareText,
  MoveHorizontal,
  MoveVertical,
  PenLine,
  RotateCcw,
  RotateCw,
  TextWrap,
} from 'lucide-react';
import { useState } from 'react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import { useWindow } from '@/shell/window/WindowContext';
import type { MenuEntry } from '@/shell/menu/types';
import { showOpenDialog } from '@/stores/file-dialogs';
import { notify } from '@/stores/notifications';
import { typeOfEntry } from '@/system/fs/types';

import { readPicture } from '../../shared/editor/readPicture';
import {
  activeEditor,
  openDialog,
  useSwatch,
  useWriter,
} from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import type { PictureAttrs, PictureLine } from '../../shared/model/picture';
import {
  defaultUnit,
  formatLength,
  LENGTH_STEP,
  LINE_WEIGHTS,
  parseLength,
  weightLabel,
} from '../../shared/model/units';

import { ALT_TEXT_DIALOG } from './AltTextDialog';
import { CROP_DIALOG } from './CropDialog';
import { pictureSize } from './insertPicture';
import { naturalPictureSize } from './naturalSize';
import {
  MAX_SIZE,
  MIN_SIZE,
  pictureAt,
  resetPicture,
  rotatePicture,
  setPicture,
  setPictureSide,
  setPictureWrap,
  WRAPS,
} from './pictureCommands';

/** Word's first outline colour: Black, Text 1. */
const OUTLINE = 'text1';
const DEFAULT_WEIGHT = 0.75;

/**
 * Picture Format, the tab Word shows while a picture is selected: swap or
 * reset it, its outline and alt text, how the text wraps, its turn and size.
 */
export function PictureFormatTab() {
  const window = useWindow();
  const picture = useWriter((state) => pictureAt(activeEditor(state))?.node.attrs as
    | PictureAttrs
    | undefined);
  const theme = useWriter((state) => docAttrs(activeEditor(state).doc).theme);
  const column = useWriter((state) => textWidth(docAttrs(activeEditor(state).doc).page));
  const run = useWriter((state) => state.run);
  const [outline, setOutline] = useSwatch('picture-outline', OUTLINE);
  const [unit] = useState(() => defaultUnit());
  const [changing, setChanging] = useState(false);
  if (!picture) return null;

  const width = picture.width ?? MIN_SIZE;
  const height = picture.height ?? MIN_SIZE;
  const floating = picture.wrap !== 'inline';
  const length = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
    step: LENGTH_STEP[unit],
    min: MIN_SIZE,
    max: MAX_SIZE,
  };

  const line = (patch: Partial<PictureLine>): PictureLine => ({
    width: picture.border?.width ?? DEFAULT_WEIGHT,
    color: picture.border?.color ?? outline,
    ...patch,
  });
  const weights = (): MenuEntry[] =>
    LINE_WEIGHTS.map((weight) => ({
      label: weightLabel(weight),
      checked: picture.border?.width === weight,
      onSelect: () => run(setPicture({ border: line({ width: weight }) })),
    }));
  const wraps = (): MenuEntry[] =>
    WRAPS.map(({ wrap, label }) => ({
      label,
      checked: picture.wrap === wrap,
      onSelect: () => run(setPictureWrap(wrap)),
    }));

  const change = async () => {
    const path = await showOpenDialog({
      windowId: window.id,
      title: 'Change Picture',
      acceptLabel: 'Insert',
      accept: (entry) => typeOfEntry(entry).category === 'image',
    });
    if (!path) return;
    setChanging(true);
    try {
      const file = await readPicture(path);
      // The new picture takes the old one's width, at its own proportions, uncropped.
      const scale = width / (file.width || 1);
      run(setPicture({ src: file.src, crop: null, height: Math.round(file.height * scale * 100) / 100 }));
    } catch {
      notify({
        appId: 'writer',
        title: 'Writer can’t use this picture',
        body: 'The file couldn’t be read as a picture.',
      });
    } finally {
      setChanging(false);
    }
  };

  const reset = async () => {
    const natural = await naturalPictureSize(picture.src);
    run(resetPicture(natural && pictureSize(natural, column)));
  };

  return (
    <>
      <RibbonGroup label="Adjust">
        <Rows>
          <Row>
            <RibbonButton
              label="Change Picture"
              showLabel
              icon={
                changing ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <FileImage size={16} />
                )
              }
              tip="Replace this picture with another, keeping its place."
              disabled={changing}
              onClick={() => void change()}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Reset Picture"
              showLabel
              icon={<ImageOff size={16} />}
              tip="Discard the size, crop, turn and outline given to this picture."
              onClick={() => void reset()}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Picture Styles">
        <Rows>
          <Row>
            <RibbonButton
              label="Picture Border"
              showLabel
              icon={
                <ColorIcon
                  icon={<PenLine size={16} />}
                  color={resolveColor(outline, theme) ?? 'transparent'}
                />
              }
              tip={`Choose the color of the picture's outline. (${colorLabel(outline)})`}
              split
              onClick={() => run(setPicture({ border: line({ color: outline }) }))}
              panel={(close) => (
                <ColorPalette
                  theme={theme}
                  value={picture.border?.color ?? undefined}
                  none={{ label: 'No Outline', value: 'none' }}
                  onPick={(color) => {
                    close();
                    if (color !== 'none') setOutline(color);
                    run(setPicture({ border: color === 'none' ? null : line({ color }) }));
                  }}
                />
              )}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Weight"
              showLabel
              tip="Choose the width of the picture's outline."
              menu={weights}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Accessibility">
        <RibbonButton
          label="Alt Text"
          size="large"
          icon={<MessageSquareText size={26} />}
          tip="Describe this picture for people who can't see it."
          onClick={() => run(openDialog(ALT_TEXT_DIALOG), false)}
        />
      </RibbonGroup>
      <RibbonGroup label="Arrange">
        <RibbonButton
          label="Wrap Text"
          size="large"
          icon={<TextWrap size={26} />}
          tip="Choose how the text flows around the picture."
          menu={wraps}
        />
        <Rows>
          <Row>
            <RibbonButton
              label="Align Left"
              icon={<AlignLeft size={16} />}
              tip="Line a floating picture up with the left margin."
              disabled={!floating}
              onClick={() => run(setPicture({ x: 0 }))}
            />
            <RibbonButton
              label="Align Center"
              icon={<AlignCenter size={16} />}
              tip="Center a floating picture between the margins."
              disabled={!floating}
              onClick={() => run(setPicture({ x: Math.round(((column - width) / 2) * 100) / 100 }))}
            />
            <RibbonButton
              label="Align Right"
              icon={<AlignRight size={16} />}
              tip="Line a floating picture up with the right margin."
              disabled={!floating}
              onClick={() => run(setPicture({ x: Math.round((column - width) * 100) / 100 }))}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Rotate Left 90°"
              icon={<RotateCcw size={16} />}
              tip="Turn the picture a quarter to the left."
              onClick={() => run(rotatePicture(-90))}
            />
            <RibbonButton
              label="Rotate Right 90°"
              icon={<RotateCw size={16} />}
              tip="Turn the picture a quarter to the right."
              onClick={() => run(rotatePicture(90))}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Size">
        <RibbonButton
          label="Crop"
          size="large"
          icon={<Crop size={26} />}
          tip="Cut away the edges of the picture."
          onClick={() => run(openDialog(CROP_DIALOG), false)}
        />
        <Rows>
          <RibbonSpin
            label="Height"
            icon={<MoveVertical size={15} />}
            value={height}
            {...length}
            onChange={(value) => run(setPictureSide('height', value))}
          />
          <RibbonSpin
            label="Width"
            icon={<MoveHorizontal size={15} />}
            value={width}
            {...length}
            onChange={(value) => run(setPictureSide('width', value))}
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}
