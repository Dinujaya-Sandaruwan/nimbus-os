import { ChevronDown } from 'lucide-react';
import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { StyleDef } from '../../shared/model/types';

import { setTableAttrs, type TableLook } from './tableCommands';
import {
  applyTableStyle,
  QUICK_TABLE_STYLES,
  TABLE_STYLE_GROUPS,
  tableStyleById,
} from './tableStyles';
import { TableStylePreview } from './TableStylePreview';
import styles from './TableTabs.module.css';

function StyleTile({
  def,
  look,
  current,
  onPick,
}: {
  def: StyleDef;
  look: TableLook;
  current: boolean;
  onPick: () => void;
}) {
  const theme = useWriter((state) => docAttrs(activeEditor(state).doc).theme);
  return (
    <button
      type="button"
      className={styles.tile}
      title={def.name}
      aria-label={def.name}
      aria-pressed={current}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
    >
      <TableStylePreview def={def} look={look} theme={theme} />
    </button>
  );
}

/** Table Design ▸ Table Styles: a row of the common ones, and all of Word's under the arrow. */
export function TableStyleGallery({ look, current }: { look: TableLook; current: string }) {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  const known = useMemo(() => docAttrs(editor.doc).styles.byId, [editor.doc]);
  // The document's own version of a style wins: it's the one a table in it draws.
  const def = (id: string) =>
    known[id]?.type === 'table' ? known[id] : tableStyleById(id);
  const quick = QUICK_TABLE_STYLES.flatMap((id) => def(id) ?? []);
  const inRow = quick.some((style) => style.id === current);
  const own = !inRow ? def(current) : undefined;
  const shown = own ? [own, ...quick.slice(0, -1)] : quick;
  return (
    <div className={styles.gallery}>
      <div className={styles.galleryRow} role="group" aria-label="Table styles">
        {shown.map((style) => (
          <StyleTile
            key={style.id}
            def={style}
            look={look}
            current={style.id === current}
            onPick={() => run(applyTableStyle(style))}
          />
        ))}
      </div>
      <RibbonButton
        label="More table styles"
        icon={<ChevronDown size={14} />}
        tip="See all the table styles."
        panel={(close) => (
          <div className={styles.allStyles}>
            {TABLE_STYLE_GROUPS.map((group) => (
              <section key={group.label}>
                <h3 className={styles.groupTitle}>{group.label}</h3>
                <div className={styles.groupTiles}>
                  {group.styles.map((style) => (
                    <StyleTile
                      key={style.id}
                      def={def(style.id) ?? style}
                      look={look}
                      current={style.id === current}
                      onPick={() => {
                        close();
                        run(applyTableStyle(def(style.id) ?? style));
                      }}
                    />
                  ))}
                </div>
              </section>
            ))}
            <button
              type="button"
              className={styles.clear}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                close();
                run(setTableAttrs({ style: 'TableNormal' }));
              }}
            >
              Clear table style
            </button>
          </div>
        )}
      />
    </div>
  );
}

