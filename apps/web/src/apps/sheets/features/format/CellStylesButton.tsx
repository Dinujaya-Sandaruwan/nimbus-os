import { Palette } from 'lucide-react';
import type { CSSProperties } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { cssColor } from '../../shared/render/colors';
import { useSheetsStore } from '../../shared/store/store';
import type { CellStyle } from '../../shared/model/styles';

import { formatCells } from './cellFormat';
import { CELL_STYLE_GROUPS } from './cellStyles';
import styles from './Format.module.css';

const line = (edge: CellStyle['borderTop'] | undefined): string | undefined => {
  if (!edge) return undefined;
  const width = edge.style === 'thick' ? 3 : edge.style === 'medium' ? 2 : 1;
  const kind = edge.style === 'double' ? 'double' : 'solid';
  return `${String(edge.style === 'double' ? 3 : width)}px ${kind} ${cssColor(edge.color) ?? '#000'}`;
};

/** A tile drawing a style as cells take it on. Sizes are capped so the grid stays even. */
function tileCss(patch: Partial<CellStyle>): CSSProperties {
  return {
    fontFamily: patch.fontName,
    fontSize: patch.fontSize ? Math.min(patch.fontSize + 1, 16) : undefined,
    fontWeight: patch.bold ? 700 : undefined,
    fontStyle: patch.italic ? 'italic' : undefined,
    color: cssColor(patch.fontColor) ?? '#000',
    background: patch.fill ? cssColor(patch.fill.color) : '#fff',
    borderTop: line(patch.borderTop),
    borderBottom: line(patch.borderBottom),
    borderLeft: line(patch.borderLeft),
    borderRight: line(patch.borderRight),
  };
}

/**
 * Home's Cell Styles: a gallery of Excel's ready-made looks. A style's
 * settings go on the cells directly, so they keep the look when saved
 * and in any other spreadsheet app.
 */
export function CellStylesButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Cell Styles"
      size="large"
      icon={<Palette size={22} />}
      tip="Pick a ready-made look for the selected cells."
      panel={(close) => (
        <div className={styles.cellStyles}>
          {CELL_STYLE_GROUPS.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <div className={styles.cellStylesHeading}>{group.label}</div>
              <div className={styles.cellStylesGrid}>
                {group.styles.map((style) => (
                  <button
                    key={style.name}
                    type="button"
                    className={styles.cellStyle}
                    title={style.name}
                    style={tileCss(style.patch)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      close();
                      formatCells(store, 'Cell Styles', style.patch);
                    }}
                  >
                    {style.name}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    />
  );
}
