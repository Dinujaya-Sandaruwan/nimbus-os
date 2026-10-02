import { useEffect, useMemo, useState } from 'react';

import { useWriter } from '../../shared/editor/store';
import { colorCss, fontCss } from '../../shared/model/css';
import { docAttrs } from '../../shared/model/document';
import { textHeight, textWidth } from '../../shared/model/page';

import styles from './PageWatermark.module.css';
import { autoSize, WATERMARK_COLOR, WATERMARK_FONT } from './watermark';

let canvas: HTMLCanvasElement | null = null;

/** How wide a text is set at one point in a font, by the browser's own measure. */
function widthPerPoint(text: string, font: string): number {
  canvas ??= document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return text.length * 0.55;
  context.font = `100px ${fontCss(font)}`;
  return context.measureText(text).width / 100;
}

/** Bumps once a font finishes loading, so text measured in its stand-in is measured again. */
function useFontsLoaded(): number {
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    const fonts = document.fonts as FontFaceSet | undefined;
    if (!fonts) return;
    const bump = () => setLoaded((count) => count + 1);
    fonts.addEventListener('loadingdone', bump);
    return () => fonts.removeEventListener('loadingdone', bump);
  }, []);
  return loaded;
}

/**
 * A page's watermark, drawn behind its text in the middle of the text
 * area as Word draws the shape it keeps in the header.
 */
export function PageWatermark() {
  const { watermark, page } = useWriter((state) => docAttrs(state.editor.doc));
  const loaded = useFontsLoaded();
  const text = watermark?.kind === 'text' ? (watermark.text ?? '') : '';
  const font = watermark?.font ?? WATERMARK_FONT;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- measured again once fonts load
  const perPoint = useMemo(() => (text ? widthPerPoint(text, font) : 0), [text, font, loaded]);
  if (!watermark) return null;

  const area = { width: textWidth(page), height: textHeight(page) };
  const box = {
    top: `${page.margins.top}pt`,
    left: `${page.margins.left + page.margins.gutter}pt`,
    width: `${area.width}pt`,
    height: `${area.height}pt`,
  };

  return (
    <div className={styles.area} style={box} aria-hidden data-watermark={watermark.kind}>
      {watermark.kind === 'text' ? (
        <span
          className={styles.text}
          style={{
            fontFamily: fontCss(font),
            fontSize: `${watermark.size ?? autoSize(area, perPoint, watermark.diagonal)}pt`,
            color: colorCss(watermark.color) ?? WATERMARK_COLOR,
            opacity: watermark.semitransparent ? 0.5 : 1,
            rotate: watermark.diagonal ? '-45deg' : undefined,
          }}
        >
          {text}
        </span>
      ) : (
        <img
          className={styles.picture}
          src={watermark.src}
          alt=""
          data-auto={watermark.scale === undefined || undefined}
          data-washout={watermark.semitransparent || undefined}
          style={{ zoom: watermark.scale }}
        />
      )}
    </div>
  );
}
