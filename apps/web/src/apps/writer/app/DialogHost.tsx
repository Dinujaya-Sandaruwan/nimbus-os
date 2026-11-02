import { useCallback, type ComponentType } from 'react';

import { DROP_CAP_DIALOG, DropCapDialog } from '../features/dropcap/DropCapDialog';
import { DATE_TIME_DIALOG, DateTimeDialog } from '../features/fields/DateTimeDialog';
import { FIELD_DIALOG, FieldDialog } from '../features/fields/FieldDialog';
import { FIND_DIALOG } from '../features/find/findDialog';
import { FindReplaceDialog } from '../features/find/FindReplaceDialog';
import { FontDialog } from '../features/font/FontDialog';
import { FONT_DIALOG } from '../features/font/keymap';
import { PAGE_NUMBER_DIALOG, PageNumberDialog } from '../features/headers/PageNumberDialog';
import { BOOKMARK_DIALOG } from '../features/links/bookmark';
import { BookmarkDialog } from '../features/links/BookmarkDialog';
import { CROSS_REFERENCE_DIALOG } from '../features/links/crossReference';
import { CrossReferenceDialog } from '../features/links/CrossReferenceDialog';
import { LINK_DIALOG } from '../features/links/link';
import { LinkDialog } from '../features/links/LinkDialog';
import { PAGE_SETUP_DIALOG } from '../features/layout/pageSetup';
import { PageSetupDialog } from '../features/layout/PageSetupDialog';
import { BulletFormatDialog } from '../features/lists/BulletFormatDialog';
import { BULLET_FORMAT_DIALOG, NUMBER_FORMAT_DIALOG } from '../features/lists/formats';
import { NumberFormatDialog } from '../features/lists/NumberFormatDialog';
import { ALT_TEXT_DIALOG, AltTextDialog } from '../features/pictures/AltTextDialog';
import { CROP_DIALOG, CropDialog } from '../features/pictures/CropDialog';
import { SET_VALUE_DIALOG } from '../features/lists/renumber';
import { SetValueDialog } from '../features/lists/SetValueDialog';
import { BORDERS_DIALOG } from '../features/paragraph/bordersShading';
import { BordersShadingDialog } from '../features/paragraph/BordersShadingDialog';
import { PARAGRAPH_DIALOG } from '../features/paragraph/dialog';
import { ParagraphDialog } from '../features/paragraph/ParagraphDialog';
import { TabsDialog } from '../features/paragraph/TabsDialog';
import { TABS_DIALOG } from '../features/paragraph/tabsModel';
import { WORD_COUNT_DIALOG } from '../features/proofing/wordCount';
import { WordCountDialog } from '../features/proofing/WordCountDialog';
import { SORT_DIALOG } from '../features/sort/sort';
import { SortDialog } from '../features/sort/SortDialog';
import { STYLE_DIALOG } from '../features/styles/define';
import { DELETE_STYLE_DIALOG, DeleteStyleDialog } from '../features/styles/DeleteStyleDialog';
import { RENAME_STYLE_DIALOG, RenameStyleDialog } from '../features/styles/RenameStyleDialog';
import { StyleDialog } from '../features/styles/StyleDialog';
import { SYMBOL_DIALOG, SymbolDialog } from '../features/symbols/SymbolDialog';
import { ConvertTextDialog } from '../features/tables/ConvertTextDialog';
import { INSERT_TABLE_DIALOG } from '../features/tables/insertTable';
import { InsertTableDialog } from '../features/tables/InsertTableDialog';
import {
  TABLE_PROPERTIES_DIALOG,
  TablePropertiesDialog,
} from '../features/tables/TablePropertiesDialog';
import { TEXT_TO_TABLE_DIALOG } from '../features/tables/textToTable';
import { TOC_DIALOG, UPDATE_TOC_DIALOG } from '../features/toc/toc';
import { TocDialog } from '../features/toc/TocDialog';
import { UpdateTocDialog } from '../features/toc/UpdateTocDialog';
import { ZOOM_DIALOG, ZoomDialog } from '../features/view/ZoomDialog';
import { WATERMARK_DIALOG } from '../features/watermark/watermark';
import { WatermarkDialog } from '../features/watermark/WatermarkDialog';
import { activeView, useWriter, useWriterStore } from '../shared/editor/store';

/** Every dialog a feature can open, by the name it opens it with. */
const DIALOGS: Record<string, ComponentType<{ onClose: () => void }>> = {
  [FONT_DIALOG]: FontDialog,
  [WATERMARK_DIALOG]: WatermarkDialog,
  [FIELD_DIALOG]: FieldDialog,
  [ALT_TEXT_DIALOG]: AltTextDialog,
  [CROP_DIALOG]: CropDialog,
  [BOOKMARK_DIALOG]: BookmarkDialog,
  [BORDERS_DIALOG]: BordersShadingDialog,
  [BULLET_FORMAT_DIALOG]: BulletFormatDialog,
  [CROSS_REFERENCE_DIALOG]: CrossReferenceDialog,
  [DATE_TIME_DIALOG]: DateTimeDialog,
  [DROP_CAP_DIALOG]: DropCapDialog,
  [DELETE_STYLE_DIALOG]: DeleteStyleDialog,
  [FIND_DIALOG]: FindReplaceDialog,
  [WORD_COUNT_DIALOG]: WordCountDialog,
  [ZOOM_DIALOG]: ZoomDialog,
  [INSERT_TABLE_DIALOG]: InsertTableDialog,
  [TABLE_PROPERTIES_DIALOG]: TablePropertiesDialog,
  [LINK_DIALOG]: LinkDialog,
  [NUMBER_FORMAT_DIALOG]: NumberFormatDialog,
  [PAGE_NUMBER_DIALOG]: PageNumberDialog,
  [PAGE_SETUP_DIALOG]: PageSetupDialog,
  [SYMBOL_DIALOG]: SymbolDialog,
  [PARAGRAPH_DIALOG]: ParagraphDialog,
  [SET_VALUE_DIALOG]: SetValueDialog,
  [RENAME_STYLE_DIALOG]: RenameStyleDialog,
  [SORT_DIALOG]: SortDialog,
  [TEXT_TO_TABLE_DIALOG]: ConvertTextDialog,
  [STYLE_DIALOG]: StyleDialog,
  [TABS_DIALOG]: TabsDialog,
  [TOC_DIALOG]: TocDialog,
  [UPDATE_TOC_DIALOG]: UpdateTocDialog,
};

/** Shows the dialog the store names, and hands the document back its focus after. */
export function DialogHost() {
  const store = useWriterStore();
  const name = useWriter((state) => state.dialog);
  const shown = useWriter((state) => state.dialogShown);
  const close = useCallback(() => {
    const { set } = store.getState();
    set({ dialog: null, dialogTarget: null });
    activeView(store.getState())?.focus();
  }, [store]);
  const Shown = name ? DIALOGS[name] : undefined;
  // A modeless dialog opened again while it shows starts afresh, from the new selection.
  return Shown ? <Shown key={`${name}-${shown}`} onClose={close} /> : null;
}
