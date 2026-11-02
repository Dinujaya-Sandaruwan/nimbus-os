import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';
import { Check, Radio, Section, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { fitsText, pageOf, setPageSetup } from '../../shared/editor/pageSetup';
import { useWriter } from '../../shared/editor/store';
import { PAPER_SIZES, paperOf, withOrientation } from '../../shared/model/page';
import type { Margins, PageSetup } from '../../shared/model/types';
import { defaultUnit, formatLength, LENGTH_STEP, parseLength } from '../../shared/model/units';

import styles from './PageSetupDialog.module.css';
import { MAX_PAGE, MIN_PAGE } from './pageSetup';

const TABS = [
  { id: 'margins', label: 'Margins' },
  { id: 'paper', label: 'Paper' },
  { id: 'layout', label: 'Layout' },
] as const;

type Tab = (typeof TABS)[number]['id'];

const isTab = (target: string | null): target is Tab => TABS.some(({ id }) => id === target);

const CUSTOM = 'custom';
const PAPERS = [
  ...PAPER_SIZES.map(({ id, name }) => [id, name] as const),
  [CUSTOM, 'Custom size'] as const,
];

/** The preview's pages fit a box this many pixels square. */
const PREVIEW = 80;

/** A page as the Preview draws it, its margins dashed, `inside` on the given side. */
function PreviewPage({ page, flip }: { page: PageSetup; flip?: boolean }) {
  const scale = PREVIEW / Math.max(page.width, page.height);
  const { top, bottom, left, right, gutter } = page.margins;
  const inside = left + gutter;
  return (
    <span
      className={styles.sheet}
      style={{ width: page.width * scale, height: page.height * scale }}
    >
      <span
        className={styles.text}
        style={{
          top: top * scale,
          bottom: bottom * scale,
          left: (flip ? right : inside) * scale,
          right: (flip ? inside : right) * scale,
        }}
      />
    </span>
  );
}

/** Layout ▸ Page Setup: the margins, paper and header distances, all at once. */
export function PageSetupDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.runBody);
  const current = useWriter((state) => pageOf(state.editor));
  const target = useWriter((state) => state.dialogTarget);
  const [unit] = useState(() => defaultUnit());
  const [tab, setTab] = useState<Tab>(isTab(target) ? target : 'margins');
  const [draft, setDraft] = useState<PageSetup>(current);
  const [problem, setProblem] = useState<string | null>(null);
  const [custom, setCustom] = useState(() => !paperOf(current));

  const change = (patch: Partial<PageSetup>) => {
    setProblem(null);
    setDraft((previous) => ({ ...previous, ...patch }));
  };
  const margin = (side: keyof Margins) => (value: number) =>
    change({ margins: { ...draft.margins, [side]: value } });
  const length = (label: string, value: number, onChange: (value: number) => void, min = 0) => (
    <SpinField
      label={label}
      value={value}
      format={(pt) => formatLength(pt, unit)}
      parse={(text) => parseLength(text, unit)}
      step={LENGTH_STEP[unit]}
      min={min}
      max={MAX_PAGE}
      onChange={onChange}
    />
  );
  // Typing a size turns the page to whichever way is longer, as Word does.
  const side = (key: 'width' | 'height') => (value: number) => {
    setCustom(true);
    const next = { ...draft, [key]: value };
    change({ [key]: value, orientation: next.width > next.height ? 'landscape' : 'portrait' });
  };

  const mirrored = Boolean(draft.mirrorMargins);
  const paper = custom ? undefined : paperOf(draft);
  const preview = (
    <Section title="Preview">
      <div className={styles.preview} aria-hidden>
        {mirrored && <PreviewPage page={draft} flip />}
        <PreviewPage page={draft} />
      </div>
    </Section>
  );

  const ok = () => {
    if (!fitsText(draft)) {
      setProblem('The margins leave no room for text. Make them or the page smaller.');
      return;
    }
    onClose();
    run(setPageSetup(draft));
  };

  return (
    <Dialog
      title="Page Setup"
      tabs={TABS}
      tab={tab}
      onTab={(next) => setTab(next as Tab)}
      width={440}
      onOk={ok}
      onCancel={onClose}
    >
      <div className={styles.page}>
        {tab === 'margins' && (
          <>
            <Section title="Margins">
              <div className={styles.grid}>
                {length('Top:', draft.margins.top, margin('top'))}
                {length('Bottom:', draft.margins.bottom, margin('bottom'))}
                {length(mirrored ? 'Inside:' : 'Left:', draft.margins.left, margin('left'))}
                {length(mirrored ? 'Outside:' : 'Right:', draft.margins.right, margin('right'))}
                {length('Gutter:', draft.margins.gutter, margin('gutter'))}
              </div>
            </Section>
            <div className={styles.grid}>
              <Section title="Orientation">
                <div className={styles.row}>
                  {(['portrait', 'landscape'] as const).map((orientation) => (
                    <Radio
                      key={orientation}
                      label={orientation === 'portrait' ? 'Portrait' : 'Landscape'}
                      name="orientation"
                      checked={draft.orientation === orientation}
                      onChange={() => change(withOrientation(draft, orientation))}
                    />
                  ))}
                </div>
              </Section>
              <Section title="Pages">
                <Select
                  label="Multiple pages:"
                  value={mirrored ? 'mirror' : 'normal'}
                  options={[
                    ['normal', 'Normal'],
                    ['mirror', 'Mirror margins'],
                  ]}
                  onChange={(value) => change({ mirrorMargins: value === 'mirror' })}
                />
              </Section>
            </div>
          </>
        )}
        {tab === 'paper' && (
          <Section title="Paper size">
            <div className={styles.grid}>
              <Select
                label="Paper size:"
                value={paper?.id ?? CUSTOM}
                options={PAPERS}
                onChange={(id) => {
                  const size = PAPER_SIZES.find((candidate) => candidate.id === id);
                  setCustom(!size);
                  if (!size) return;
                  const [short, long] = [size.width, size.height];
                  change(
                    draft.orientation === 'landscape'
                      ? { width: long, height: short }
                      : { width: short, height: long },
                  );
                }}
              />
              <span />
              {length('Width:', draft.width, side('width'), MIN_PAGE)}
              {length('Height:', draft.height, side('height'), MIN_PAGE)}
            </div>
          </Section>
        )}
        {tab === 'layout' && (
          <Section title="Headers and footers">
            <div className={styles.checks}>
              <Check
                label="Different odd and even"
                checked={draft.evenAndOdd}
                onChange={(evenAndOdd) => change({ evenAndOdd })}
              />
              <Check
                label="Different first page"
                checked={draft.titlePage}
                onChange={(titlePage) => change({ titlePage })}
              />
            </div>
            <div className={styles.grid}>
              {length('Header from edge:', draft.margins.header, margin('header'))}
              {length('Footer from edge:', draft.margins.footer, margin('footer'))}
            </div>
          </Section>
        )}
        {preview}
        {problem && (
          <div className={fields.note} role="alert">
            {problem}
          </div>
        )}
      </div>
    </Dialog>
  );
}
