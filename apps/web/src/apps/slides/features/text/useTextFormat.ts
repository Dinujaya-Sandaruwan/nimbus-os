import { currentFormat } from '../../shared/store/ops';
import { useSlides, useSlidesApi } from '../../shared/store/store';

/** The format at the caret or of what's selected, kept up to date. */
export function useTextFormat() {
  const store = useSlidesApi();
  useSlides((state) => state.caretTick);
  useSlides((state) => state.selection);
  useSlides((state) => state.deck);
  useSlides((state) => state.editor);
  useSlides((state) => state.cellRange);
  return currentFormat(store.getState());
}

/** Whether the selection holds text a font command could change. */
export function useHasText(): boolean {
  return useTextFormat() !== null;
}
