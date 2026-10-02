import type {
  SheetReadContext,
  WorkbookReadContext,
  XlsxExtension,
} from '../../../shared/ooxml/extension';
import { attr, kid, kids } from '../../../shared/ooxml/xml';

/** Gives each worksheet hook the elements it owns, and each extLst hook its `<ext>`. */
export function readSheetHooks(
  root: Element | undefined,
  extensions: readonly XlsxExtension[],
  ctx: SheetReadContext,
) {
  const exts = kids(kid(root, 'extLst'), 'ext');
  for (const extension of extensions) {
    for (const [name, hook] of Object.entries(extension.worksheet ?? {})) {
      const elements = kids(root, name);
      if (hook.read && elements.length) hook.read(elements, ctx);
    }
    for (const [uri, hook] of Object.entries(extension.worksheetExt ?? {})) {
      const elements = exts.filter((ext) => attr(ext, 'uri')?.toLowerCase() === uri.toLowerCase());
      if (hook.read && elements.length) hook.read(elements, ctx);
    }
  }
}

/** Gives each workbook hook the elements it owns, then lets each extension read the package. */
export function readWorkbookHooks(
  root: Element,
  extensions: readonly XlsxExtension[],
  ctx: WorkbookReadContext,
) {
  for (const extension of extensions)
    for (const [name, hook] of Object.entries(extension.workbook ?? {})) {
      const elements = kids(root, name);
      if (hook.read && elements.length) hook.read(elements, ctx);
    }
  for (const extension of extensions) extension.readPackage?.(ctx);
}
