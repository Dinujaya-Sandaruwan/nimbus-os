import type { CSSProperties, ReactNode } from 'react';

import { columnName } from '../../shared/model/address';
import type { IndexSpan } from '../../shared/model/pageSetup';
import { HEADING_HEIGHT, HEADING_WIDTH, PX_PER_INCH } from '../../shared/layout/pages';

import { headerRuns, type HeaderRun, type PageFacts } from './headerFooter';
import { pageBlocks, type JobPage } from './job';
import styles from './Print.module.css';

/** What goes in a block of a page: the app composes it from the grid and the charts. */
export type PrintRegion = (args: {
  from: JobPage['from'];
  rows: IndexSpan;
  cols: IndexSpan;
}) => ReactNode;

function Run({ run }: { run: HeaderRun }) {
  const style: CSSProperties = {
    fontWeight: run.bold ? 700 : undefined,
    fontStyle: run.italic ? 'italic' : undefined,
    textDecoration:
      [run.underline && 'underline', run.strike && 'line-through'].filter(Boolean).join(' ') ||
      undefined,
    fontFamily: run.font,
    fontSize: run.size ? `${String(run.size)}pt` : undefined,
  };
  return <span style={style}>{run.text}</span>;
}

function Box({ source, facts, side }: { source: string; facts: PageFacts; side: string }) {
  return (
    <div data-side={side}>
      {headerRuns(source, facts).map((run, index) => (
        <Run key={index} run={run} />
      ))}
    </div>
  );
}

/** The letters and numbers along a block's top and left, for Print Headings. */
function Headings({ item, x, y }: { item: JobPage; x: number; y: number }) {
  const { axes } = item.from;
  const { blocks } = pageBlocks(item);
  const heads: ReactNode[] = [];
  const seenCols = new Set<IndexSpan>();
  const seenRows = new Set<IndexSpan>();
  for (const block of blocks) {
    if (!seenCols.has(block.cols)) {
      seenCols.add(block.cols);
      for (let col = block.cols.first; col <= block.cols.last; col++) {
        const width = axes.cols.size(col);
        if (width <= 0) continue;
        const left = x + block.x + axes.cols.offset(col) - axes.cols.offset(block.cols.first);
        heads.push(
          <div
            key={`c${String(col)}`}
            className={styles.heading}
            style={{ left, top: 0, width, height: HEADING_HEIGHT }}
          >
            {columnName(col)}
          </div>,
        );
      }
    }
    if (!seenRows.has(block.rows)) {
      seenRows.add(block.rows);
      for (let row = block.rows.first; row <= block.rows.last; row++) {
        const height = axes.rows.size(row);
        if (height <= 0) continue;
        const top = y + block.y + axes.rows.offset(row) - axes.rows.offset(block.rows.first);
        heads.push(
          <div
            key={`r${String(row)}`}
            className={styles.heading}
            style={{ left: 0, top, width: HEADING_WIDTH, height }}
          >
            {row + 1}
          </div>,
        );
      }
    }
  }
  return heads;
}

/**
 * One sheet of paper at 96 dpi, as it prints: the header and footer at their
 * margins, and the cells between the margins at the print scale.
 */
export function PrintedPage({
  item,
  total,
  file,
  folder,
  date,
  region,
}: {
  item: JobPage;
  /** Pages in the whole job, for &N. */
  total: number;
  file: string;
  folder: string;
  date: Date;
  region: PrintRegion;
}) {
  const { from, number } = item;
  const { pages, sheet } = from;
  const { setup, paper, scale } = pages;
  const { margins } = setup;
  const paperWidth = paper.width * PX_PER_INCH;
  const paperHeight = paper.height * PX_PER_INCH;
  const left = margins.left * PX_PER_INCH;
  const top = margins.top * PX_PER_INCH;
  const room = {
    width: paperWidth - left - margins.right * PX_PER_INCH,
    height: paperHeight - top - margins.bottom * PX_PER_INCH,
  };
  const facts: PageFacts = { page: number, pages: total, date, file, folder, sheet: sheet.name };
  const { blocks, width, height } = pageBlocks(item);
  const headX = setup.headings ? HEADING_WIDTH : 0;
  const headY = setup.headings ? HEADING_HEIGHT : 0;
  const factor = scale / 100;
  const body = {
    left: left + (setup.centerHorizontally ? (room.width - (width + headX) * factor) / 2 : 0),
    top: top + (setup.centerVertically ? (room.height - (height + headY) * factor) / 2 : 0),
  };
  const band = (place: CSSProperties, text: { left: string; center: string; right: string }) => (
    <div
      className={styles.band}
      style={{ left, width: room.width, ...place }}
    >
      <Box source={text.left} facts={facts} side="left" />
      <Box source={text.center} facts={facts} side="center" />
      <Box source={text.right} facts={facts} side="right" />
    </div>
  );
  return (
    <div
      className={styles.sheetOfPaper}
      style={{ width: paperWidth, height: paperHeight }}
      data-page={number}
    >
      {band({ top: margins.header * PX_PER_INCH }, setup.header)}
      {band({ bottom: margins.footer * PX_PER_INCH }, setup.footer)}
      <div
        className={styles.body}
        style={{ ...body, width: width + headX, height: height + headY, transform: `scale(${String(factor)})` }}
      >
        {setup.headings && <Headings item={item} x={headX} y={headY} />}
        {blocks.map((block) => (
          <div
            key={`${String(block.rows.first)}:${String(block.cols.first)}`}
            className={styles.block}
            style={{
              left: headX + block.x,
              top: headY + block.y,
              width: block.width,
              height: block.height,
            }}
          >
            {region({ from, rows: block.rows, cols: block.cols })}
          </div>
        ))}
      </div>
    </div>
  );
}
