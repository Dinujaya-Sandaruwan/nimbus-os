/**
 * How a sheet prints: Page Layout's groups, the Page Setup dialog, the
 * .xlsx parts that keep it, and what Insert and Delete do to it.
 */
export { PageSetupDialog } from './PageSetupDialog';
export {
  HeaderFooterButton,
  PageSetupGroup,
  ScaleToFitGroup,
  SheetOptionsGroup,
} from './PageSetupGroups';
export { usePageSetupShifts } from './pageSetupShifter';
export { pageSetupXlsx } from './xlsx/pageSetupXml';
