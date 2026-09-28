import { EditorView } from 'prosemirror-view';
import { useLayoutEffect, useRef, useState } from 'react';

import { docAttrs } from '../../shared/model/document';
import { colorCss } from '../../shared/model/css';
import { textWidth } from '../../shared/model/page';
import { DocumentStyles } from '../../shared/editor/DocumentStyles';
import { newScope } from '../../shared/editor/scope';
import { useWriter, useWriterStore } from '../../shared/editor/store';
import '../../shared/editor/document.css';
import '../../shared/editor/fonts';

import { PAGE_GAP, PX_PER_PT, pagination } from './pagination';
import styles from './PrintLayout.module.css';

/**
 * The document as pages on a grey desk, as Word's Print Layout shows it:
 * one editable body over a stack of sheets, with the pagination plugin
 * pushing each page's text down onto its sheet.
 */
export function PrintLayout() {
  const store = useWriterStore();
  const mount = useRef<HTMLDivElement>(null);
  const [scope] = useState(newScope);
  const attrs = useWriter((state) => docAttrs(state.editor.doc));
  const zoom = useWriter((state) => state.zoom);
  const pageCount = useWriter((state) => state.pageCount);
  const { page, theme } = attrs;

  useLayoutEffect(() => {
    const host = mount.current;
    if (!host) return;
    const plugin = pagination((count, current) => {
      const writer = store.getState();
      if (writer.pageCount !== count || writer.currentPage !== current)
        writer.set({ pageCount: count, currentPage: current });
    });
    const base = store.getState().editor;
    const state = base.reconfigure({ plugins: [...base.plugins, plugin] });
    store.getState().set({ editor: state });
    const view = new EditorView(host, {
      state,
      dispatchTransaction: (tr) => store.getState().apply(tr),
      attributes: { class: 'w-body', spellcheck: 'true' },
    });
    store.getState().attach(view);
    view.focus();
    return () => {
      const writer = store.getState();
      writer.attach(null);
      view.destroy();
      const plugins = writer.editor.plugins.filter((candidate) => candidate !== plugin);
      writer.set({
        editor: writer.editor.reconfigure({ plugins }),
        pageCount: 1,
        currentPage: 1,
      });
    };
  }, [store]);

  const pageHeight = page.height * PX_PER_PT;
  const pitch = pageHeight + PAGE_GAP;
  const background = colorCss(attrs.background ?? undefined) ?? '#fff';

  return (
    <div className={styles.desk}>
      <DocumentStyles scope={scope} styles={attrs.styles} theme={theme} />
      <div className={styles.pages} style={{ zoom }}>
        <div
          className={`${styles.sheets} ${scope}`}
          lang={attrs.settings.lang}
          style={{ width: `${page.width}pt`, height: pageCount * pitch - PAGE_GAP }}
        >
          {Array.from({ length: pageCount }, (_, index) => (
            <div
              key={index}
              className={styles.page}
              style={{ top: index * pitch, height: pageHeight, background }}
            />
          ))}
          <div
            className={styles.body}
            style={{
              top: `${page.margins.top}pt`,
              left: `${page.margins.left + page.margins.gutter}pt`,
              width: `${textWidth(page)}pt`,
            }}
          >
            <div ref={mount} />
          </div>
        </div>
      </div>
    </div>
  );
}
