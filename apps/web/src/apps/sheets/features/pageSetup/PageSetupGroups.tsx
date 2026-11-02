import {
  Columns3,
  FileText,
  PanelTop,
  Printer,
  RectangleHorizontal,
  Rows3,
  SquareDashed,
} from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck, RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import {
  MARGIN_PRESETS,
  PAPER_SIZES,
  pageSetupOf,
  SCALE_MAX,
  SCALE_MIN,
} from '../../shared/model/pageSetup';
import { resetBreaks } from '../../shared/store/pageBreaks';
import { changePageSetup, PAGE_SETUP } from '../../shared/store/pageSetup';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { changeView, showsHeadings } from '../../shared/store/view';

import {
  clearPrintArea,
  hasBreakHere,
  insertBreakHere,
  removeBreakHere,
  setPrintArea,
  type PageSetupTab,
} from './commands';
import styles from './PageSetup.module.css';

const inches = (value: number) => `${String(value)}"`;

function usePageSetup() {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  const sheet = useSheets(activeSheetOf);
  return { store, sheet, setup: pageSetupOf(sheet) };
}

/** Insert > Header & Footer: the Page Setup tab that writes them. */
export function HeaderFooterButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Header & Footer"
      icon={<PanelTop size={22} strokeWidth={1.4} aria-hidden="true" />}
      size="large"
      tip="Add a header or footer, as page numbers or the date, to the printed pages."
      onClick={() => store.getState().openDialog(PAGE_SETUP, 'headerFooter')}
    />
  );
}

/** Page Layout > Page Setup: Margins, Orientation, Size, Print Area, Breaks and Print Titles. */
export function PageSetupGroup() {
  const { store, sheet, setup } = usePageSetup();
  const open = (tab: PageSetupTab) => store.getState().openDialog(PAGE_SETUP, tab);

  const margins = (): MenuEntry[] => [
    ...MARGIN_PRESETS.map(({ name, margins: preset }) => ({
      label: `${name}  (top ${inches(preset.top)}, left ${inches(preset.left)})`,
      checked: JSON.stringify(setup.margins) === JSON.stringify(preset),
      onSelect: () => changePageSetup(store, 'Margins', { margins: preset }),
    })),
    { type: 'separator' },
    { label: 'Custom Margins...', onSelect: () => open('margins') },
  ];
  const orientation = (): MenuEntry[] =>
    (['portrait', 'landscape'] as const).map((each) => ({
      label: each === 'portrait' ? 'Portrait' : 'Landscape',
      checked: setup.orientation === each,
      onSelect: () => changePageSetup(store, 'Orientation', { orientation: each }),
    }));
  const size = (): MenuEntry[] =>
    PAPER_SIZES.map((paper) => ({
      label: `${paper.name}  (${String(paper.width)}" x ${String(paper.height)}")`,
      checked: setup.paper === paper.id,
      onSelect: () => changePageSetup(store, 'Paper Size', { paper: paper.id }),
    }));
  const printArea = (): MenuEntry[] => [
    { label: 'Set Print Area', onSelect: () => setPrintArea(store) },
    {
      label: 'Clear Print Area',
      disabled: !setup.printArea,
      onSelect: () => clearPrintArea(store),
    },
  ];
  const breaks = (): MenuEntry[] => [
    { label: 'Insert Page Break', onSelect: () => insertBreakHere(store) },
    {
      label: 'Remove Page Break',
      disabled: !hasBreakHere(store),
      onSelect: () => removeBreakHere(store),
    },
    {
      label: 'Reset All Page Breaks',
      disabled: !sheet.pageBreaks,
      onSelect: () => resetBreaks(store),
    },
  ];

  return (
    <RibbonGroup
      label="Page Setup"
      launcher={{ label: 'Page Setup', onClick: () => open('page') }}
    >
      <RibbonButton
        label="Margins"
        icon={<SquareDashed size={22} />}
        size="large"
        tip="Set the size of the margins for the whole sheet."
        menu={margins}
      />
      <RibbonButton
        label="Orientation"
        icon={<RectangleHorizontal size={22} />}
        size="large"
        tip="Print the pages in portrait or landscape."
        menu={orientation}
      />
      <RibbonButton
        label="Size"
        icon={<FileText size={22} />}
        size="large"
        tip="Choose a paper size for the sheet."
        menu={size}
      />
      <RibbonButton
        label="Print Area"
        icon={<Printer size={22} />}
        size="large"
        tip="Mark the selection as what prints, instead of the whole sheet."
        menu={printArea}
      />
      <RibbonButton
        label="Breaks"
        icon={<Rows3 size={22} />}
        size="large"
        tip="Start a new page above and to the left of the active cell."
        menu={breaks}
      />
      <RibbonButton
        label="Print Titles"
        icon={<Columns3 size={22} />}
        size="large"
        tip="Repeat rows or columns on every printed page."
        onClick={() => open('sheet')}
      />
    </RibbonGroup>
  );
}

const FIT_CHOICES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const fitLabel = (pages: number) =>
  pages === 0 ? 'Automatic' : `${String(pages)} page${pages === 1 ? '' : 's'}`;

/** Page Layout > Scale to Fit: Width, Height and Scale. */
export function ScaleToFitGroup() {
  const { store, setup } = usePageSetup();
  const wide = setup.fitTo?.wide ?? 0;
  const tall = setup.fitTo?.tall ?? 0;
  const fit = (next: { wide: number; tall: number }) =>
    changePageSetup(store, 'Scale to Fit', {
      fitTo: next.wide === 0 && next.tall === 0 ? null : next,
    });
  const choices = (current: number, pick: (pages: number) => void) =>
    FIT_CHOICES.map((pages) => ({
      label: fitLabel(pages),
      checked: current === pages,
      onSelect: () => pick(pages),
    }));
  return (
    <RibbonGroup
      label="Scale to Fit"
      launcher={{
        label: 'Page Setup',
        onClick: () => store.getState().openDialog(PAGE_SETUP, 'page'),
      }}
    >
      <Rows>
        <div className={styles.fit}>
          <span>Width:</span>
          <RibbonButton
            label={fitLabel(wide)}
            showLabel
            tip="Shrink the printout to at most this many pages wide."
            menu={() => choices(wide, (pages) => fit({ wide: pages, tall }))}
          />
        </div>
        <div className={styles.fit}>
          <span>Height:</span>
          <RibbonButton
            label={fitLabel(tall)}
            showLabel
            tip="Shrink the printout to at most this many pages tall."
            menu={() => choices(tall, (pages) => fit({ wide, tall: pages }))}
          />
        </div>
        {setup.fitTo ? (
          <div className={styles.fit} data-off>
            <span>Scale:</span>
            <output className={styles.scale}>Fit</output>
          </div>
        ) : (
          <RibbonSpin
            label="Scale:"
            value={setup.scale}
            format={(value) => `${String(value)}%`}
            parse={(text) => {
              const value = parseInt(text, 10);
              return value >= SCALE_MIN && value <= SCALE_MAX ? value : null;
            }}
            step={5}
            min={SCALE_MIN}
            max={SCALE_MAX}
            onChange={(scale) => changePageSetup(store, 'Scale', { scale })}
          />
        )}
      </Rows>
    </RibbonGroup>
  );
}

/** Page Layout > Sheet Options: whether gridlines and headings show, and whether they print. */
export function SheetOptionsGroup() {
  const { store, sheet, setup } = usePageSetup();
  return (
    <RibbonGroup
      label="Sheet Options"
      launcher={{
        label: 'Page Setup',
        onClick: () => store.getState().openDialog(PAGE_SETUP, 'sheet'),
      }}
    >
      <div className={styles.options} role="group" aria-label="Gridlines">
        <span>Gridlines</span>
        <RibbonCheck
          label="View"
          checked={sheet.showGridlines}
          onChange={(showGridlines) => changeView(store, sheet.id, { showGridlines })}
        />
        <RibbonCheck
          label="Print"
          checked={setup.gridlines}
          onChange={(gridlines) => changePageSetup(store, 'Print Gridlines', { gridlines })}
        />
      </div>
      <div className={styles.options} role="group" aria-label="Headings">
        <span>Headings</span>
        <RibbonCheck
          label="View"
          checked={showsHeadings(sheet)}
          onChange={(showHeadings) => changeView(store, sheet.id, { showHeadings })}
        />
        <RibbonCheck
          label="Print"
          checked={setup.headings}
          onChange={(headings) => changePageSetup(store, 'Print Headings', { headings })}
        />
      </div>
    </RibbonGroup>
  );
}
