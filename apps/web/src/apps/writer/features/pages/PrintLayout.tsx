import { EditorView } from 'prosemirror-view';
import { useLayoutEffect, useRef, useState } from 'react';

import { docAttrs } from '../../shared/model/document';
import { colorCss } from '../../shared/model/css';
import { DocumentStyles } from '../../shared/editor/DocumentStyles';
import { newScope } from '../../shared/editor/scope';
import { useWriter, useWriterStore } from '../../shared/editor/store';
import '../../shared/editor/document.css';
import '../../shared/editor/fonts';

import styles from './PrintLayout.module.css';

/** The document as pages on a grey desk, as Word's Print Layout shows it. */
export function PrintLayout() {
  const store = useWriterStore();
  const mount = useRef<HTMLDivElement>(null);
  const [scope] = useState(newScope);
  const attrs = useWriter((state) => docAttrs(state.editor.doc));
  const zoom = useWriter((state) => state.zoom);
  const { page, theme } = attrs;

  useLayoutEffect(() => {
    const host = mount.current;
    if (!host) return;
    const view = new EditorView(host, {
      state: store.getState().editor,
      dispatchTransaction: (tr) => store.getState().apply(tr),
      attributes: { class: 'w-body', spellcheck: 'true' },
    });
    store.getState().attach(view);
    view.focus();
    return () => {
      store.getState().attach(null);
      view.destroy();
    };
  }, [store]);

  return (
    <div className={styles.desk}>
      <DocumentStyles scope={scope} styles={attrs.styles} theme={theme} />
      <div className={styles.pages} style={{ zoom }}>
        <div
          className={`${styles.page} ${scope}`}
          lang={attrs.settings.lang}
          style={{
            width: `${page.width}pt`,
            minHeight: `${page.height}pt`,
            padding: `${page.margins.top}pt ${page.margins.right}pt ${page.margins.bottom}pt ${page.margins.left}pt`,
            background: colorCss(attrs.background ?? undefined) ?? '#fff',
          }}
        >
          <div ref={mount} />
        </div>
      </div>
    </div>
  );
}
