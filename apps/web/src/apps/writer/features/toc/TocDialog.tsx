import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Section, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { useWriter } from '../../shared/editor/store';
import type { TabLeader } from '../../shared/model/types';

import { afterLayout } from './afterLayout';
import styles from './Toc.module.css';
import {
  currentToc,
  DEFAULT_TOC,
  insertToc,
  MAX_TOC_LEVELS,
  tocOptions,
  updateToc,
  type TocOptions,
} from './toc';

const LEADERS: readonly (readonly [TabLeader, string])[] = [
  ['none', '(none)'],
  ['dot', '........'],
  ['hyphen', '--------'],
  ['underscore', '________'],
];

const LEADER_CHAR: Record<TabLeader, string> = {
  none: ' ',
  dot: '.',
  hyphen: '-',
  underscore: '_',
  middleDot: '·',
};

/** Print Preview: headings as the table will set them, with their pages. */
function PrintPreview({ options }: { options: TocOptions }) {
  const levels = Math.min(options.levels, 3);
  return (
    <div className={styles.preview} aria-label="Print Preview">
      {[1, 2, 3].slice(0, levels).map((level) => (
        <div
          key={level}
          style={{
            display: 'flex',
            paddingLeft: (level - 1) * 12,
            gap: options.rightAlign ? 0 : 4,
          }}
        >
          <span>Heading {level}</span>
          {options.pageNumbers && options.rightAlign && (
            <span
              style={{
                flex: 1,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                letterSpacing: 1,
              }}
            >
              {LEADER_CHAR[options.leader].repeat(80)}
            </span>
          )}
          {options.pageNumbers && <span>{level * 2 - 1}</span>}
        </div>
      ))}
    </div>
  );
}

/** Web Preview: the headings as links, with no page numbers. */
function WebPreview({ options }: { options: TocOptions }) {
  return (
    <div className={styles.preview} aria-label="Web Preview">
      {[1, 2, 3].slice(0, Math.min(options.levels, 3)).map((level) => (
        <span
          key={level}
          className={options.links ? styles.webLink : undefined}
          style={{ paddingLeft: (level - 1) * 12 }}
        >
          Heading {level}
        </span>
      ))}
    </div>
  );
}

/**
 * References ▸ Table of Contents ▸ Custom Table of Contents…: how many
 * heading levels to list, and how page numbers and links show. OK
 * rebuilds the table there is, keeping its title, or puts one in.
 */
export function TocDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.runBody);
  const editor = useWriter((state) => state.editor);
  const [options, setOptions] = useState<TocOptions>(() => {
    const toc = currentToc(editor);
    return toc ? tocOptions(toc.node) : DEFAULT_TOC;
  });
  const set = (patch: Partial<TocOptions>) => setOptions({ ...options, ...patch });

  return (
    <Dialog
      title="Table of Contents"
      width={520}
      onCancel={onClose}
      onOk={() => {
        onClose();
        if (run(insertToc(null, options)) && options.pageNumbers)
          afterLayout(() => run(updateToc(true), false));
      }}
    >
      <div className={styles.previews}>
        <Section title="Print Preview">
          <PrintPreview options={options} />
        </Section>
        <Section title="Web Preview">
          <WebPreview options={options} />
        </Section>
      </div>
      <div className={styles.options}>
        <div>
          <Check
            label="Show page numbers"
            checked={options.pageNumbers}
            onChange={(pageNumbers) => set({ pageNumbers })}
          />
          <Check
            label="Right align page numbers"
            checked={options.rightAlign}
            disabled={!options.pageNumbers}
            onChange={(rightAlign) => set({ rightAlign })}
          />
          <Select
            label="Tab leader:"
            value={options.leader}
            options={LEADERS}
            disabled={!options.pageNumbers || !options.rightAlign}
            onChange={(leader) => set({ leader: leader as TabLeader })}
          />
        </div>
        <div>
          <Check
            label="Use hyperlinks instead of page numbers"
            checked={options.links}
            onChange={(links) => set({ links })}
          />
          <SpinField
            label="Show levels:"
            value={options.levels}
            format={String}
            parse={(text) => (/^\d+$/.test(text.trim()) ? Number(text) : null)}
            step={1}
            min={1}
            max={MAX_TOC_LEVELS}
            onChange={(levels) => set({ levels })}
          />
        </div>
      </div>
    </Dialog>
  );
}
