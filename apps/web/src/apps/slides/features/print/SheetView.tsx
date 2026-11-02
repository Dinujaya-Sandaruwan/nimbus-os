/** One sheet of paper: slides at a size that fits it, notes or lines beside them. */
import type { CSSProperties } from 'react';

import type { Deck } from '../../shared/model/types';
import { SlideThumb } from '../../shared/render/SlideView';

import styles from './Print.module.css';
import type { Paper, PrintLayout, Sheet } from './sheets';

const MARGIN = 60;

function thumbWidth(deck: Deck, paper: Paper, layout: PrintLayout): number {
  const across = paper.width - MARGIN * 2;
  const down = paper.height - MARGIN * 2;
  const aspect = deck.size.w / deck.size.h;
  if (layout === 'handout2') return Math.min(across, ((down - 40) / 2) * aspect);
  if (layout === 'handout3') return Math.min(across * 0.52, ((down - 60) / 3) * aspect);
  if (layout === 'handout6') return Math.min((across - 30) / 2, ((down - 60) / 3) * aspect);
  return Math.min(across, down * 0.45 * aspect);
}

export function SheetView({
  deck,
  sheet,
  layout,
  paper,
}: {
  deck: Deck;
  sheet: Sheet;
  layout: PrintLayout;
  paper: Paper;
}) {
  const size: CSSProperties = { width: paper.width, height: paper.height };
  if (layout === 'slides') {
    const [only] = sheet.slides;
    return (
      <div className={styles.sheet} style={size}>
        {only && (
          <SlideThumb deck={deck} surface={only.slide} width={paper.width} number={only.number} />
        )}
      </div>
    );
  }
  const width = thumbWidth(deck, paper, layout);
  if (layout === 'notes') {
    const [only] = sheet.slides;
    return (
      <div className={styles.sheet} style={{ ...size, padding: MARGIN }} data-layout="notes">
        {only && (
          <>
            <div className={styles.notesSlide}>
              <SlideThumb deck={deck} surface={only.slide} width={width} number={only.number} />
            </div>
            <p className={styles.notesText}>{only.slide.notes}</p>
            <span className={styles.pageNumber}>{only.number}</span>
          </>
        )}
      </div>
    );
  }
  return (
    <div className={styles.sheet} style={{ ...size, padding: MARGIN }} data-layout={layout}>
      {sheet.slides.map(({ slide, number }) => (
        <div key={slide.id} className={styles.handoutRow}>
          <div className={styles.handoutSlide}>
            <SlideThumb deck={deck} surface={slide} width={width} number={number} />
          </div>
          {layout === 'handout3' && (
            <div className={styles.lines}>
              {Array.from({ length: 6 }, (_, index) => (
                <i key={index} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
