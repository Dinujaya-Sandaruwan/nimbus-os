/** The right-click menu of a slide's thumbnail. */
import type { MenuEntry } from '@/shell/menu/types';

import {
  copySlides,
  deleteSlides,
  duplicateSlides,
  newSlide,
  pasteSlides,
  resetSlides,
  toggleHidden,
  type Store,
} from '../../shared/store/ops';

export function slideMenu(store: Store): MenuEntry[] {
  const { deck, slideIds, currentId } = store.getState();
  const current = deck.slides.find((slide) => slide.id === currentId);
  return [
    { label: 'New Slide', shortcut: 'Ctrl+M', onSelect: () => newSlide(store) },
    { label: 'Duplicate Slide', shortcut: 'Ctrl+D', onSelect: () => duplicateSlides(store) },
    {
      label: 'Delete Slide',
      disabled: slideIds.length >= deck.slides.length,
      onSelect: () => deleteSlides(store),
    },
    { type: 'separator' },
    { label: 'Copy', onSelect: () => copySlides(store) },
    { label: 'Paste', onSelect: () => pasteSlides(store) },
    { type: 'separator' },
    { label: 'Reset Slide', onSelect: () => resetSlides(store) },
    { label: current?.hidden ? 'Show Slide' : 'Hide Slide', onSelect: () => toggleHidden(store) },
  ];
}
