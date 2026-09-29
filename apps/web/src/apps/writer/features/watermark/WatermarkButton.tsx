import { FileX2, Settings2, Stamp } from 'lucide-react';
import type { MouseEvent } from 'react';

import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import { colorCss, fontCss } from '../../shared/model/css';
import type { Watermark } from '../../shared/model/types';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import styles from './Watermark.module.css';
import {
  currentWatermark,
  sameWatermark,
  setWatermark,
  WATERMARK_COLOR,
  WATERMARK_DIALOG,
  WATERMARK_FONT,
  WATERMARK_GALLERY,
} from './watermark';

const keep = (event: MouseEvent) => event.preventDefault();

/** A small page with the watermark on it, as the gallery shows each one. */
function Sample({ watermark }: { watermark: Watermark }) {
  return (
    <span className={styles.page}>
      <span
        className={styles.mark}
        data-diagonal={watermark.diagonal || undefined}
        style={{
          fontFamily: fontCss(watermark.font ?? WATERMARK_FONT),
          color: colorCss(watermark.color) ?? WATERMARK_COLOR,
          opacity: watermark.semitransparent ? 0.5 : 1,
        }}
      >
        {watermark.text}
      </span>
    </span>
  );
}

/** Design ▸ Watermark: text behind every page's content, or a picture. */
export function WatermarkButton() {
  const run = useWriter((state) => state.run);
  const current = useWriter((state) => currentWatermark(activeEditor(state)));
  return (
    <RibbonButton
      label="Watermark"
      size="large"
      icon={<Stamp size={26} />}
      tip="Add ghosted text behind the content on the page, such as “Confidential” or “Urgent”."
      panel={(close) => (
        <div className={styles.gallery}>
          {WATERMARK_GALLERY.map(({ heading, presets }) => (
            <div key={heading}>
              <div className={styles.heading}>{heading}</div>
              <div className={styles.presets}>
                {presets.map(({ name, watermark }) => (
                  <button
                    key={name}
                    type="button"
                    className={styles.preset}
                    aria-label={name}
                    aria-pressed={sameWatermark(current, watermark)}
                    title={name}
                    onMouseDown={keep}
                    onClick={() => {
                      close();
                      run(setWatermark(watermark));
                    }}
                  >
                    <Sample watermark={watermark} />
                    {name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className={styles.separator} />
          <button
            type="button"
            className={styles.command}
            onMouseDown={keep}
            onClick={() => {
              close();
              run(openDialog(WATERMARK_DIALOG));
            }}
          >
            <Settings2 size={14} />
            Custom Watermark…
          </button>
          <button
            type="button"
            className={styles.command}
            disabled={!current}
            onMouseDown={keep}
            onClick={() => {
              close();
              run(setWatermark(null));
            }}
          >
            <FileX2 size={14} />
            Remove Watermark
          </button>
        </div>
      )}
    />
  );
}
