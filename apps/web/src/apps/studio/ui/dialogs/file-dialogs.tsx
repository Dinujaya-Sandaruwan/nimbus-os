/**
 * File › New and File › Export As: the size and background of a new
 * document, and a flattened copy's format, quality and scale with a
 * preview of the encoded result.
 */
import { useEffect, useState } from 'react';

import { exportFile, newDocument } from '../../commands/file';
import type { RGB } from '../../engine/color';
import { MAX_SIDE } from '../../io/codec';
import { encodeExport, exportPixels, SAVE_FORMATS, type SaveFormat } from '../../io/files';
import type { ToolApi } from '../../tools/types';
import { Spinner } from '../Spinner';
import { Dialog } from './Dialog';
import styles from './dialogs.module.css';
import { ChoiceField, ColorField, Columns, NumberField, Section, TextField } from './fields';

interface DialogProps {
  api: ToolApi;
  onClose: () => void;
}

const megabytes = (width: number, height: number): string => {
  const mb = (width * height * 4) / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(0)}M` : `${mb.toFixed(1)}M`;
};

interface Preset {
  id: string;
  label: string;
  width: number;
  height: number;
  resolution: number;
}

const PRESETS: Preset[] = [
  { id: 'default', label: 'Default (1280 × 800)', width: 1280, height: 800, resolution: 72 },
  { id: 'hd', label: 'HD (1920 × 1080)', width: 1920, height: 1080, resolution: 72 },
  { id: 'uhd', label: '4K UHD (3840 × 2160)', width: 3840, height: 2160, resolution: 72 },
  { id: 'square', label: 'Square Post (1080 × 1080)', width: 1080, height: 1080, resolution: 72 },
  { id: 'story', label: 'Story (1080 × 1920)', width: 1080, height: 1920, resolution: 72 },
  { id: 'letter', label: 'US Letter (300 ppi)', width: 2550, height: 3300, resolution: 300 },
  { id: 'a4', label: 'A4 (300 ppi)', width: 2480, height: 3508, resolution: 300 },
  { id: 'icon', label: 'Icon (512 × 512)', width: 512, height: 512, resolution: 72 },
];

const PRESET_OPTIONS = [
  ...PRESETS.map(({ id, label }) => ({ value: id, label })),
  { value: 'custom', label: 'Custom' },
];

type Contents = 'white' | 'black' | 'background' | 'transparent';

const CONTENTS: { value: Contents; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'background', label: 'Background Color' },
  { value: 'transparent', label: 'Transparent' },
];

export function NewDocumentDialog({ api, onClose }: DialogProps) {
  const [name, setName] = useState('Untitled');
  const [preset, setPreset] = useState('default');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(800);
  const [resolution, setResolution] = useState(72);
  const [contents, setContents] = useState<Contents>('white');

  const choosePreset = (id: string) => {
    setPreset(id);
    const chosen = PRESETS.find((p) => p.id === id);
    if (!chosen) return;
    setWidth(chosen.width);
    setHeight(chosen.height);
    setResolution(chosen.resolution);
  };

  const background = (): RGB | null => {
    if (contents === 'white') return { r: 255, g: 255, b: 255 };
    if (contents === 'black') return { r: 0, g: 0, b: 0 };
    if (contents === 'background') return api.store.getState().background;
    return null;
  };

  return (
    <Dialog
      title="New Document"
      okLabel="Create"
      onOk={() => {
        onClose();
        newDocument(api, {
          name: name.trim() || 'Untitled',
          width,
          height,
          resolution,
          background: background(),
        });
      }}
      onCancel={onClose}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <ChoiceField label="Preset" value={preset} options={PRESET_OPTIONS} onChange={choosePreset} />
      <Section title="Size">
        <Columns>
          <NumberField
            label="Width"
            value={width}
            min={1}
            max={MAX_SIDE}
            unit="px"
            noSlider
            onChange={(v) => {
              setWidth(v);
              setPreset('custom');
            }}
          />
          <NumberField
            label="Height"
            value={height}
            min={1}
            max={MAX_SIDE}
            unit="px"
            noSlider
            onChange={(v) => {
              setHeight(v);
              setPreset('custom');
            }}
          />
        </Columns>
        <ChoiceField
          label="Orientation"
          value={width > height ? 'landscape' : 'portrait'}
          options={[
            { value: 'portrait', label: 'Portrait' },
            { value: 'landscape', label: 'Landscape' },
          ]}
          onChange={(orientation) => {
            if ((orientation === 'landscape') === width > height) return;
            setWidth(height);
            setHeight(width);
          }}
        />
        <NumberField
          label="Resolution"
          value={resolution}
          min={1}
          max={9999}
          unit="ppi"
          noSlider
          onChange={setResolution}
        />
      </Section>
      <ChoiceField
        label="Background Contents"
        value={contents}
        options={CONTENTS}
        onChange={setContents}
      />
      <div className={styles.info}>Image Size: {megabytes(width, height)}</div>
    </Dialog>
  );
}

const EXPORT_FORMATS = SAVE_FORMATS.filter((f) => !f.layered);

const kilobytes = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** The largest side of the preview image. */
const PREVIEW_SIDE = 240;

interface Encoded {
  bytes: number;
  url: string;
}

export function ExportDialog({ api, onClose }: DialogProps) {
  const doc = api.store.getState().doc;
  const [format, setFormat] = useState<SaveFormat | undefined>(EXPORT_FORMATS[0]);
  const [quality, setQuality] = useState(90);
  const [scale, setScale] = useState(100);
  const [matteColor, setMatteColor] = useState<RGB>({ r: 255, g: 255, b: 255 });
  const [encoded, setEncoded] = useState<Encoded | 'failed' | null>(null);
  const [estimated, setEstimated] = useState('');

  const width = Math.max(1, Math.round((doc.width * scale) / 100));
  const height = Math.max(1, Math.round((doc.height * scale) / 100));
  const options = { quality: quality / 100, scale: scale / 100, matte: matteColor };

  const settings = JSON.stringify([format?.extension, quality, scale, matteColor]);

  // Encodes the real output after a pause, for its size and a preview.
  useEffect(() => {
    if (!format) return;
    let cancelled = false;
    let url: string | null = null;
    const handle = window.setTimeout(() => {
      const pixels = exportPixels(api.store.getState().doc, format, {
        quality: quality / 100,
        scale: scale / 100,
        matte: matteColor,
      });
      encodeExport(pixels, format, quality / 100)
        .then((bytes) => {
          if (cancelled) return;
          url = URL.createObjectURL(new Blob([bytes], { type: format.mime }));
          setEncoded({ bytes: bytes.length, url });
          setEstimated(settings);
        })
        .catch(() => {
          if (cancelled) return;
          setEncoded('failed');
          setEstimated(settings);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, format, quality, scale, matteColor, settings]);

  if (!format) return null;
  const fit = Math.min(1, PREVIEW_SIDE / Math.max(width, height));

  return (
    <Dialog
      title="Export As"
      okLabel="Export…"
      width={420}
      onOk={async () => {
        if (await exportFile(api, format, options)) onClose();
      }}
      onCancel={onClose}
    >
      {encoded && encoded !== 'failed' && (
        <img
          className={styles.exportPreview}
          src={encoded.url}
          alt="Export preview"
          width={Math.max(1, Math.round(width * fit))}
          height={Math.max(1, Math.round(height * fit))}
        />
      )}
      <div className={styles.info}>
        {width} × {height} px ·{' '}
        {encoded === null ? 'Estimating…' : encoded === 'failed' ? '—' : kilobytes(encoded.bytes)}
        {estimated !== settings && (
          <>
            {' '}
            <Spinner size={10} />
          </>
        )}
      </div>
      <Section title="File Settings">
        <ChoiceField
          label="Format"
          value={format.extension}
          options={EXPORT_FORMATS.map((f) => ({ value: f.extension, label: f.label }))}
          onChange={(extension) => setFormat(EXPORT_FORMATS.find((f) => f.extension === extension))}
        />
        {format.lossy && (
          <NumberField
            label="Quality"
            value={quality}
            min={1}
            max={100}
            unit="%"
            onChange={setQuality}
          />
        )}
        {format.opaque && <ColorField label="Matte" value={matteColor} onChange={setMatteColor} />}
      </Section>
      <Section title="Image Size">
        <NumberField
          label="Scale"
          value={scale}
          min={1}
          max={Math.floor((MAX_SIDE / Math.max(doc.width, doc.height)) * 100)}
          unit="%"
          onChange={setScale}
        />
      </Section>
    </Dialog>
  );
}
