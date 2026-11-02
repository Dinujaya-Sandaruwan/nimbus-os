import type { TabDef } from '@/components/office/OfficeRibbon';

import { AutoSumButton } from '../../features/autosum/AutoSumButton';
import { DeleteButton, InsertButton } from '../../features/cells/CellsButtons';
import { CutCopyButtons, PasteButton } from '../../features/clipboard/ClipboardButtons';
import { FormatPainterButton } from '../../features/clipboard/PainterButton';
import { ClearButton } from '../../features/clear/ClearButton';
import { ConditionalFormattingButton } from '../../features/conditionalFormatting';
import {
  FlashFillButton,
  RemoveDuplicatesButton,
  TextToColumnsButton,
} from '../../features/datatools';
import {
  AdvancedFilterButton,
  ClearFilterButton,
  FilterToggleButton,
  ReapplyFilterButton,
} from '../../features/filter';
import { FindSelectButton } from '../../features/find/FindSelectButton';
import { CellStylesButton } from '../../features/format/CellStylesButton';
import { FormatGroups } from '../../features/format/FormatGroups';
import { FunctionMenus, InsertFunctionButton } from '../../features/functions/FunctionLibrary';
import { DefinedNames } from '../../features/names/DefinedNames';
import { OutlineRibbonGroup } from '../../features/outline';
import { ZOOM_DIALOG } from '../../features/status/ZoomDialog';
import { QuickSortButtons, SortButton } from '../../features/sort';
import { PivotTableButton, RecommendedPivotsButton, RefreshAllButton } from '../../features/pivot';
import { InsertChartButtons } from '../../features/charts';
import { PicturesButton } from '../../features/pictures';
import { LinkButton } from '../../features/links';
import {
  DeleteCommentsButton,
  NewCommentButton,
  NotesButton,
  ShowCommentsButton,
  StepCommentButton,
} from '../../features/notes';
import {
  AllowEditRangesButton,
  ProtectSheetButton,
  ProtectWorkbookButton,
} from '../../features/protection';
import { FormatAsTableButton, InsertTableButton } from '../../features/tables';
import { DataValidationButton } from '../../features/validation';
import { WhatIfButton } from '../../features/whatIf/WhatIfButton';
import { ShowGroup } from '../../features/view/ShowGroup';
import { ViewsGroup } from '../../features/view/ViewsGroup';
import { WindowGroup } from '../../features/view/WindowGroup';
import { ZoomGroup } from '../../features/view/ZoomGroup';

import { HomeFillButton } from '../HomeFillButton';
import { SortFilterButton } from '../SortFilterMenu';

import { DataTab } from './DataTab';
import { FormulasTab } from './FormulasTab';
import { AuditingGroup, CalculationGroup } from '../../features/auditing';
import { FormatButton } from './FormatButton';
import { HomeTab } from './HomeTab';
import { InsertTab } from './InsertTab';
import { PageLayoutTab } from './PageLayoutTab';
import {
  HeaderFooterButton,
  PageSetupGroup,
  ScaleToFitGroup,
  SheetOptionsGroup,
} from '../../features/pageSetup';
import { ReviewTab } from './ReviewTab';
import { ViewTab } from './ViewTab';

/**
 * The ribbon's tabs in Excel's order. Each tab lays out its groups in its
 * own file; a feature's group or button goes in by being passed to its tab
 * here, so the tab files never import features.
 */
export function ribbonTabs(): TabDef[] {
  return [
    {
      id: 'home',
      label: 'Home',
      keyTip: 'H',
      content: (
        <HomeTab
          format={<FormatGroups />}
          paste={<PasteButton />}
          cutCopy={<CutCopyButtons />}
          formatPainter={<FormatPainterButton />}
          cellsInsert={<InsertButton />}
          cellsDelete={<DeleteButton />}
          cellsFormat={<FormatButton />}
          autoSum={<AutoSumButton />}
          fill={<HomeFillButton />}
          clear={<ClearButton />}
          sortFilter={<SortFilterButton />}
          findSelect={<FindSelectButton />}
          conditionalFormatting={<ConditionalFormattingButton />}
          formatAsTable={<FormatAsTableButton />}
          cellStyles={<CellStylesButton />}
        />
      ),
    },
    {
      id: 'insert',
      label: 'Insert',
      keyTip: 'N',
      content: (
        <InsertTab
          pivotTable={<PivotTableButton />}
          recommendedPivots={<RecommendedPivotsButton />}
          table={<InsertTableButton />}
          pictures={<PicturesButton />}
          charts={<InsertChartButtons />}
          link={<LinkButton />}
          comment={<NewCommentButton />}
          headerFooter={<HeaderFooterButton />}
        />
      ),
    },
    {
      id: 'page-layout',
      label: 'Page Layout',
      keyTip: 'P',
      content: (
        <PageLayoutTab
          pageSetup={<PageSetupGroup />}
          scaleToFit={<ScaleToFitGroup />}
          sheetOptions={<SheetOptionsGroup />}
        />
      ),
    },
    {
      id: 'formulas',
      label: 'Formulas',
      keyTip: 'M',
      content: (
        <FormulasTab
          insertFunction={<InsertFunctionButton />}
          autoSum={<AutoSumButton large />}
          functionMenus={<FunctionMenus />}
          definedNames={<DefinedNames />}
          auditing={<AuditingGroup />}
          calculation={<CalculationGroup />}
        />
      ),
    },
    {
      id: 'data',
      label: 'Data',
      keyTip: 'A',
      content: (
        <DataTab
          refreshAll={<RefreshAllButton />}
          quickSort={<QuickSortButtons />}
          sort={<SortButton />}
          filter={<FilterToggleButton />}
          clearFilter={<ClearFilterButton />}
          reapplyFilter={<ReapplyFilterButton />}
          advancedFilter={<AdvancedFilterButton />}
          flashFill={<FlashFillButton />}
          removeDuplicates={<RemoveDuplicatesButton />}
          textToColumns={<TextToColumnsButton />}
          dataValidation={<DataValidationButton />}
          outline={<OutlineRibbonGroup />}
          whatIf={<WhatIfButton />}
        />
      ),
    },
    {
      id: 'review',
      label: 'Review',
      keyTip: 'R',
      content: (
        <ReviewTab
          protectSheet={<ProtectSheetButton />}
          protectWorkbook={<ProtectWorkbookButton />}
          allowEditRanges={<AllowEditRangesButton />}
          notes={<NotesButton />}
          newComment={<NewCommentButton />}
          deleteComments={<DeleteCommentsButton />}
          previousComment={<StepCommentButton direction={-1} />}
          nextComment={<StepCommentButton direction={1} />}
          showComments={<ShowCommentsButton />}
        />
      ),
    },
    {
      id: 'view',
      label: 'View',
      keyTip: 'W',
      content: (
        <ViewTab
          views={<ViewsGroup />}
          show={<ShowGroup />}
          zoom={<ZoomGroup dialog={ZOOM_DIALOG} />}
          window={<WindowGroup />}
        />
      ),
    },
  ];
}
