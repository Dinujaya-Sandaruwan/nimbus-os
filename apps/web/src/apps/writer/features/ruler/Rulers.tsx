import { useState } from 'react';

import type { TabAlign } from '../../shared/model/types';
import { defaultUnit } from '../../shared/model/units';

import { HorizontalRuler } from './HorizontalRuler';
import { TabMark } from './marks';
import { nextTabKind, rulerScale, tabName } from './ruler';
import styles from './Ruler.module.css';
import type { RulerFrame } from './useSheetBox';
import { VerticalRuler } from './VerticalRuler';

/**
 * View ▸ Ruler: a ruler across the top of the pages and one down their
 * left, measured in the unit Word would pick, with the box that picks the
 * kind of tab stop a click sets where they meet. They take the page
 * layout's grid areas `corner`, `top` and `left`.
 */
export function Rulers({
  frame,
  onTabs,
  onPageSetup,
}: {
  frame: RulerFrame;
  onTabs?: () => void;
  onPageSetup?: () => void;
}) {
  const [scale] = useState(() => rulerScale(defaultUnit()));
  const [tabKind, setTabKind] = useState<TabAlign>('left');
  return (
    <>
      <button
        type="button"
        className={styles.corner}
        title={`${tabName(tabKind)}: click the ruler to set one. Click here for another kind.`}
        aria-label={tabName(tabKind)}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setTabKind(nextTabKind(tabKind))}
      >
        <TabMark align={tabKind} />
      </button>
      <HorizontalRuler
        frame={frame}
        scale={scale}
        tabKind={tabKind}
        onTabs={onTabs}
        onPageSetup={onPageSetup}
      />
      <VerticalRuler frame={frame} scale={scale} onPageSetup={onPageSetup} />
    </>
  );
}
