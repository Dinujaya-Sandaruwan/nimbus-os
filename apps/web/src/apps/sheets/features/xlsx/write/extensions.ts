import type {
  SheetWriteContext,
  WorkbookWriteContext,
  XlsxExtension,
} from '../../../shared/ooxml/extension';
import { el, join, type Markup } from '../../../shared/ooxml/xml';

const isEmpty = (markup: Markup) => join([markup]) === '';

/**
 * Adds what each worksheet hook writes to a sheet's elements, replacing
 * the core's default for elements a hook writes (`pageMargins`), and the
 * extLst hooks' `<ext>`s as the sheet's `<extLst>`.
 */
export function writeSheetHooks(
  elements: Map<string, Markup>,
  extensions: readonly XlsxExtension[],
  ctx: SheetWriteContext,
) {
  const exts: Markup[] = [];
  for (const extension of extensions) {
    for (const [name, hook] of Object.entries(extension.worksheet ?? {})) {
      const markup = hook.write?.(ctx);
      if (!isEmpty(markup)) elements.set(name, markup);
    }
    for (const hook of Object.values(extension.worksheetExt ?? {})) {
      const markup = hook.write?.(ctx);
      if (!isEmpty(markup)) exts.push(markup);
    }
  }
  if (exts.length) elements.set('extLst', el('extLst', {}, exts));
}

/** Adds what each workbook hook writes to the workbook part's elements. */
export function writeWorkbookHooks(
  elements: Map<string, Markup>,
  extensions: readonly XlsxExtension[],
  ctx: WorkbookWriteContext,
) {
  for (const extension of extensions)
    for (const [name, hook] of Object.entries(extension.workbook ?? {})) {
      const markup = hook.write?.(ctx);
      if (!isEmpty(markup)) elements.set(name, markup);
    }
}
