import { memo } from 'react';

import type { CellDecorator } from '../../shared/grid/contracts';
import type { SheetAxes } from '../../shared/layout/axes';
import { rangesOverlap, type RangeRef } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle, type StyleTable } from '../../shared/model/styles';
import type { DateSystem } from '../../shared/format/dates';
import { fillColor } from '../../shared/render/cellCss';
import { cellText, formulaShown, textPad } from '../../shared/render/cellText';
import { fillBackground } from '../../shared/render/fillCss';

import { Items } from './Items';
import { bordersOf, lookOf, type RowItem } from './rowLayout';
import styles from './Grid.module.css';

export interface MergeLayerProps {
  sheet: Sheet;
  styles: StyleTable;
  axes: SheetAxes;
  scale: number;
  /** The rows and columns drawn. */
  area: RangeRef;
  baseX: number;
  baseY: number;
  dateSystem: DateSystem;
  decorators: readonly CellDecorator[];
  /** Changes whenever the sheet does. */
  revision: number;
  fonts: number;
}

/**
 * Merged cells, each drawn as one cell over the area it covers: its
 * top-left cell's fill, borders and text, hiding the gridlines inside.
 */
export const MergeLayer = memo(function MergeLayer(props: MergeLayerProps) {
  const { sheet, axes, scale, area, baseX, baseY } = props;
  return sheet.merges
    .filter((merge) => rangesOverlap(merge, area))
    .map((merge) => {
      const left = axes.cols.offset(merge.left);
      const top = axes.rows.offset(merge.top);
      const width = axes.cols.offset(merge.right + 1) - left;
      const height = axes.rows.offset(merge.bottom + 1) - top;
      if (width <= 0 || height <= 0) return null;
      const cell = sheet.cells.get(merge.top)?.get(merge.left);
      const style = getStyle(
        props.styles,
        cell?.style ?? sheet.rowStyles.get(merge.top) ?? sheet.colStyles.get(merge.left) ?? 0,
      );
      const look = props.decorators.length
        ? lookOf(props.decorators, sheet, merge.top, merge.left, cell, style)
        : null;
      const fill = look?.fill ?? fillColor(style.fill);
      const [shown, shownStyle] = formulaShown(props.sheet, cell, style);
      const text = cellText(shown, shownStyle, look, width, scale, props.dateSystem, fill);
      const items: RowItem[] = [];
      if (fill)
        items.push({
          kind: 'fill',
          key: 'f',
          left: -1,
          width: width + 1,
          color: fill,
          background: look?.fill ? undefined : fillBackground(style.fill, scale),
        });
      if (text)
        items.push({
          kind: 'text',
          key: 't',
          clipLeft: 0,
          clipWidth: width,
          cellLeft: 0,
          cellWidth: width,
          text,
          pad: textPad(scale),
        });
      items.push(
        ...bordersOf(
          'e',
          {
            top: style.borderTop,
            bottom: style.borderBottom,
            left: style.borderLeft,
            right: style.borderRight,
          },
          0,
          width,
          height,
          scale,
        ),
      );
      return (
        <div
          key={`${merge.top}:${merge.left}`}
          className={styles.merge}
          style={{ left: left - baseX, top: top - baseY, width, height }}
          data-merge={`${merge.top}:${merge.left}`}
        >
          {!fill && (
            <div className={styles.mergeBack} style={{ width: width - 1, height: height - 1 }} />
          )}
          <Items items={items} height={height} />
        </div>
      );
    });
});
