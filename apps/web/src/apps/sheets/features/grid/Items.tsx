import type { CSSProperties } from 'react';

import { lineCss } from '../../shared/render/cellCss';
import type { CellText } from '../../shared/render/cellText';

import type { RowItem, TextItem } from './rowLayout';
import styles from './Grid.module.css';

/** A cell's text inside its clip box, lined up as its alignment says. */
export function TextBox({
  text,
  cellLeft,
  cellWidth,
  height,
  pad,
}: {
  text: CellText;
  cellLeft: number;
  cellWidth: number;
  height: number;
  pad: number;
}) {
  const justify =
    text.align === 'right' ? 'flex-end' : text.align === 'center' ? 'center' : 'flex-start';
  const style: CSSProperties = {
    left: cellLeft,
    width: cellWidth,
    height,
    paddingLeft: pad + (text.align === 'left' || text.align === 'distributed' ? text.indent : 0),
    paddingRight: pad + (text.align === 'right' || text.align === 'distributed' ? text.indent : 0),
    justifyContent: text.wrap ? undefined : justify,
    alignItems:
      text.vAlign === 'top' ? 'flex-start' : text.vAlign === 'center' ? 'center' : 'flex-end',
    font: text.font,
    color: text.color,
    textDecoration: text.decoration,
    textAlign: text.wrap ? (text.align === 'distributed' ? 'justify' : text.align) : undefined,
    // Distributed spreads the last line too; a lone word sits in the middle.
    textAlignLast:
      text.align === 'distributed' ? (/\s/.test(text.text) ? 'justify' : 'center') : undefined,
  };
  const rotated =
    text.rotation === 255
      ? ({ writingMode: 'vertical-rl', textOrientation: 'upright' } as CSSProperties)
      : text.rotation
        ? { transform: `rotate(${-text.rotation}deg)` }
        : undefined;
  return (
    <div className={text.wrap ? `${styles.text} ${styles.wrap}` : styles.text} style={style}>
      <span
        className={text.vertAlign === 'baseline' ? undefined : styles[text.vertAlign]}
        style={text.rtl ? { ...rotated, direction: 'rtl' } : rotated}
      >
        {text.text}
      </span>
    </div>
  );
}

function Text({ item, height }: { item: TextItem; height: number }) {
  return (
    <div
      className={styles.clip}
      style={{ left: item.clipLeft, width: item.clipWidth, height: height - 1 }}
    >
      <TextBox
        text={item.text}
        cellLeft={item.cellLeft}
        cellWidth={item.cellWidth}
        height={height - 1}
        pad={item.pad}
      />
    </div>
  );
}

/** Draws a row's or merged cell's items, in a box `height` pixels tall. */
export function Items({ items, height }: { items: readonly RowItem[]; height: number }) {
  return items.map((item) => {
    switch (item.kind) {
      case 'fill':
        return (
          <div
            key={item.key}
            className={styles.fill}
            style={{
              left: item.left,
              width: item.width,
              height: height + 1,
              background: item.background ?? item.color,
            }}
          />
        );
      case 'mask':
        return (
          <div
            key={item.key}
            className={styles.mask}
            style={{ left: item.left, height: height - 1 }}
          />
        );
      case 'text':
        return <Text key={item.key} item={item} height={height} />;
      case 'bar':
        return (
          <div
            key={item.key}
            className={styles.bar}
            style={{
              left: item.left + item.bar.start * item.width,
              width: (item.bar.end - item.bar.start) * item.width,
              height: Math.max(0, height - 5),
              background: item.bar.gradient
                ? `linear-gradient(to right, ${item.bar.color}, #fff)`
                : item.bar.color,
              borderColor: item.bar.border,
            }}
          />
        );
      case 'icon':
        return (
          <div
            key={item.key}
            className={styles.icon}
            style={{ left: item.left, height: height - 1 }}
          >
            {item.icon}
          </div>
        );
      case 'border': {
        const horizontal = item.side === 'top' || item.side === 'bottom';
        return (
          <div
            key={item.key}
            className={styles.border}
            style={{
              left: item.left,
              top: item.top,
              width: horizontal ? item.width : 0,
              height: horizontal ? 0 : item.height,
              ...lineCss(item.line, horizontal),
            }}
          />
        );
      }
      case 'diagonal':
        return (
          <svg
            key={item.key}
            className={styles.diagonal}
            style={{ left: item.left, width: item.width, height }}
            aria-hidden
          >
            {item.up && (
              <line
                x1="0"
                y1="100%"
                x2="100%"
                y2="0"
                stroke={item.up.color}
                strokeWidth={item.up.width}
                strokeDasharray={item.up.dash?.join(' ')}
              />
            )}
            {item.down && (
              <line
                x1="0"
                y1="0"
                x2="100%"
                y2="100%"
                stroke={item.down.color}
                strokeWidth={item.down.width}
                strokeDasharray={item.down.dash?.join(' ')}
              />
            )}
          </svg>
        );
    }
  });
}
