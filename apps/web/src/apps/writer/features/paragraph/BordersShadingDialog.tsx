import { useState } from 'react';

import { resolveColor } from '@/components/office/color';
import { Dialog } from '@/components/office/Dialog';
import { ColorField, Select } from '@/components/office/DialogFields';

import { selectionRun } from '../../shared/editor/format';
import { selectionPara } from '../../shared/editor/paragraph';
import { useWriter, useWriterStore } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { BorderPanel } from './BorderPanel';
import {
  applyBordersShading,
  borderDraft,
  boxOfText,
  PAGE_SIDES,
  pageSpace,
  PARAGRAPH_SIDES,
  paragraphSpace,
  type ApplyTo,
  type BorderDraft,
  type BordersShadingChange,
} from './bordersShading';
import styles from './BordersShadingDialog.module.css';
import { wholeParagraphs } from './commands';

type Tab = 'borders' | 'page' | 'shading';

const TABS = [
  { id: 'borders', label: 'Borders' },
  { id: 'page', label: 'Page Border' },
  { id: 'shading', label: 'Shading' },
] as const;

const APPLY_TO: readonly (readonly [ApplyTo, string])[] = [
  ['paragraph', 'Paragraph'],
  ['text', 'Text'],
];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What the selection has now, for each thing the dialog can apply to. */
function useCurrent() {
  const store = useWriterStore();
  // The dialog shows the selection as it was when it opened.
  const [current] = useState(() => {
    const { editor } = store.getState();
    const para = selectionPara(editor);
    const run = selectionRun(editor);
    const { page, theme } = docAttrs(editor.doc);
    const applyTo: ApplyTo = wholeParagraphs(editor) ? 'paragraph' : 'text';
    return {
      applyTo,
      theme,
      borders: {
        paragraph: borderDraft(para.borders ?? {}),
        text: borderDraft(boxOfText(run.border)),
      },
      shading: { paragraph: para.shading ?? 'auto', text: run.shading ?? 'auto' },
      page: borderDraft(page.borders ?? {}),
    };
  });
  return current;
}

const isTab = (id: string | null): id is Tab => TABS.some((tab) => tab.id === id);

/**
 * Home ▸ Paragraph ▸ Borders ▸ Borders and Shading: every border and the
 * shading of the paragraphs or the text, and the border around each page.
 * Opened for `page`, as Design ▸ Page Borders opens it, it starts on that tab.
 */
export function BordersShadingDialog({
  onClose,
  initialTab,
}: {
  onClose: () => void;
  initialTab?: Tab;
}) {
  const run = useWriter((state) => state.run);
  const target = useWriter((state) => state.dialogTarget);
  const current = useCurrent();
  const { theme } = current;
  const [tab, setTab] = useState<Tab>(initialTab ?? (isTab(target) ? target : 'borders'));
  const [applyTo, setApplyTo] = useState<ApplyTo>(current.applyTo);
  const [borders, setBorders] = useState(current.borders);
  const [shading, setShading] = useState(current.shading);
  const [page, setPage] = useState<BorderDraft>(current.page);

  const ok = () => {
    const change: BordersShadingChange = { applyTo };
    if (!same(borders[applyTo].borders, current.borders[applyTo].borders))
      change.borders = borders[applyTo].borders;
    if (shading[applyTo] !== current.shading[applyTo]) change.shading = shading[applyTo];
    if (!same(page.borders, current.page.borders)) change.page = page.borders;
    run(applyBordersShading(change));
    onClose();
  };

  // Word keeps the Borders and Shading tabs' Apply to in step.
  const applyToBox = (
    <Select
      label="Apply to:"
      value={applyTo}
      options={APPLY_TO}
      onChange={(value) => setApplyTo(value as ApplyTo)}
    />
  );
  const fill = resolveColor(shading[applyTo], theme) ?? 'transparent';

  return (
    <Dialog
      title="Borders and Shading"
      width={620}
      tabs={TABS}
      tab={tab}
      onTab={(id) => setTab(id as Tab)}
      onOk={ok}
      onCancel={onClose}
    >
      {tab === 'borders' && (
        <BorderPanel
          kind={applyTo}
          draft={borders[applyTo]}
          theme={theme}
          sides={PARAGRAPH_SIDES}
          space={paragraphSpace}
          applyTo={applyToBox}
          onChange={(draft) => setBorders({ ...borders, [applyTo]: draft })}
        />
      )}
      {tab === 'page' && (
        <BorderPanel
          kind="page"
          draft={page}
          theme={theme}
          sides={PAGE_SIDES}
          space={pageSpace}
          applyTo={
            <Select
              label="Apply to:"
              value="all"
              options={[['all', 'Whole document']]}
              onChange={() => undefined}
            />
          }
          onChange={setPage}
        />
      )}
      {tab === 'shading' && (
        <div className={styles.panel}>
          <div className={styles.pen}>
            <ColorField
              label="Fill:"
              value={shading[applyTo]}
              theme={theme}
              none={{ label: 'No Color', value: 'auto' }}
              onChange={(color) => setShading({ ...shading, [applyTo]: color })}
            />
          </div>
          <div className={styles.previewColumn}>
            <span className={styles.heading}>Preview</span>
            <div className={styles.preview}>
              <div className={styles.sample}>
                {applyTo === 'paragraph' ? (
                  <div className={styles.paraBox} style={{ background: fill }}>
                    <div className={styles.line} />
                    <div className={styles.line} />
                    <div className={styles.line} />
                  </div>
                ) : (
                  <div className={styles.textRow}>
                    <span className={styles.word} />
                    <span
                      className={styles.word}
                      style={{ background: fill, outline: `2px solid ${fill}` }}
                    />
                    <span className={styles.word} />
                  </div>
                )}
              </div>
            </div>
            {applyToBox}
          </div>
        </div>
      )}
    </Dialog>
  );
}
