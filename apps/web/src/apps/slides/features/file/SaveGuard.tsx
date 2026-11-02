import { useCloseGuard } from '@/shell/window/WindowContext';

import { isDirty, useSlides } from '../../shared/store/store';

import { useFileContext } from './context';
import { confirmClose } from './save';

/** Asks to save a presentation with changes before its window closes. */
export function SaveGuard() {
  const ctx = useFileContext();
  const dirty = useSlides(isDirty);
  useCloseGuard(dirty ? () => confirmClose(ctx) : null);
  return null;
}
