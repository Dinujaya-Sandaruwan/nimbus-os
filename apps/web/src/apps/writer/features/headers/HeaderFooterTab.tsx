import { ArrowDownToLine, ArrowUpToLine, PanelBottom, PanelTop, X } from 'lucide-react';
import { useState } from 'react';

import { useWriter, useWriterStore } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { PageSetup } from '../../shared/model/types';
import {
  defaultUnit,
  formatLength,
  parseLength,
  PT_PER_CM,
  PT_PER_INCH,
  type MeasureUnit,
} from '../../shared/model/units';
import { RibbonButton } from '../../shared/ui/RibbonButton';
import { RibbonCheck, RibbonSpin } from '../../shared/ui/RibbonFields';
import { RibbonGroup, Rows } from '../../shared/ui/RibbonGroup';

import { HeaderFooterGroup } from './HeaderFooterGroup';
import { parseStoryName, storyName } from './stories';

const STEP: Record<MeasureUnit, number> = {
  in: PT_PER_INCH / 10,
  cm: PT_PER_CM / 10,
  mm: PT_PER_CM / 10,
  pt: 1,
  pi: 12,
};

/**
 * Header & Footer, the tab Word shows while a header or footer is open:
 * move between them, set which pages have their own, and place them.
 */
export function HeaderFooterTab() {
  const store = useWriterStore();
  const page = useWriter((state) => docAttrs(state.editor.doc).page);
  const open = parseStoryName(useWriter((state) => state.storyName));
  const set = useWriter((state) => state.set);
  const [unit] = useState(() => defaultUnit());
  const length = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
    step: STEP[unit],
    min: 0,
    max: 22 * PT_PER_INCH,
  };

  // Page setup belongs to the body, so it's one step to undo there.
  const setPage = (change: Partial<PageSetup>) => {
    const writer = store.getState();
    const current = docAttrs(writer.editor.doc).page;
    writer.apply(writer.editor.tr.setDocAttribute('page', { ...current, ...change }));
  };
  const goTo = (part: 'headers' | 'footers') => {
    if (open && open.part !== part) set({ storyName: storyName(part, open.page) });
  };

  return (
    <>
      <HeaderFooterGroup />
      <RibbonGroup label="Navigation">
        <RibbonButton
          label="Go to Header"
          icon={<ArrowUpToLine size={26} />}
          size="large"
          tip="Move to the header on this page."
          disabled={open?.part !== 'footers'}
          onClick={() => goTo('headers')}
        />
        <RibbonButton
          label="Go to Footer"
          icon={<ArrowDownToLine size={26} />}
          size="large"
          tip="Move to the footer on this page."
          disabled={open?.part !== 'headers'}
          onClick={() => goTo('footers')}
        />
      </RibbonGroup>
      <RibbonGroup label="Options">
        <Rows>
          <RibbonCheck
            label="Different First Page"
            checked={page.titlePage}
            onChange={(titlePage) => setPage({ titlePage })}
          />
          <RibbonCheck
            label="Different Odd & Even Pages"
            checked={page.evenAndOdd}
            onChange={(evenAndOdd) => setPage({ evenAndOdd })}
          />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Position">
        <Rows>
          <RibbonSpin
            label="Header from Top"
            icon={<PanelTop size={15} />}
            value={page.margins.header}
            {...length}
            onChange={(header) => setPage({ margins: { ...page.margins, header } })}
          />
          <RibbonSpin
            label="Footer from Bottom"
            icon={<PanelBottom size={15} />}
            value={page.margins.footer}
            {...length}
            onChange={(footer) => setPage({ margins: { ...page.margins, footer } })}
          />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Close">
        <RibbonButton
          label="Close Header and Footer"
          icon={<X size={26} />}
          size="large"
          keys="Escape"
          tip="Go back to typing in the body of the document."
          onClick={() => set({ storyName: null })}
        />
      </RibbonGroup>
    </>
  );
}
