/** What ribbon controls most often want to know, as hooks. */
import { useShallow } from 'zustand/react/shallow';

import type { ColorTheme } from '@/components/office/color';

import { masterOf, paletteOf } from '../model/resolve';
import type { SlideElement } from '../model/types';

import { currentSurface, selectedElements, useSlides } from './store';

export function useSelected(): SlideElement[] {
  return useSlides(useShallow(selectedElements));
}

/** The colours of the theme of what's on the canvas. */
export function usePalette(): ColorTheme {
  return useSlides((state) => paletteOf(masterOf(state.deck, currentSurface(state))));
}
