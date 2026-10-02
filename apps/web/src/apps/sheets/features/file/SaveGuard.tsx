import { useCloseGuard } from '@/shell/window/WindowContext';

import { isDirty, useSheets } from '../../shared/store/store';

import { useFileContext } from './context';
import { confirmClose } from './save';

/** Asks to save a workbook with changes before its window closes. */
export function SaveGuard() {
  const ctx = useFileContext();
  const dirty = useSheets(isDirty);
  useCloseGuard(dirty ? () => confirmClose(ctx) : null);
  return null;
}
