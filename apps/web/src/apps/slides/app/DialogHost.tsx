/** Shows the dialog the store names, at the level that lets it float over the whole window. */
import type { ComponentType } from 'react';

import { ChartDataDialog } from '../features/charts/ChartDataDialog';
import { SlideSizeDialog } from '../features/design/SlideSizeDialog';
import { FindDialog } from '../features/find/FindDialog';
import { FootersDialog } from '../features/insert/FootersDialog';
import { RenameLayoutDialog } from '../features/master/RenameLayoutDialog';
import { LinkDialog } from '../features/text/LinkDialog';
import { useSlides, useSlidesApi } from '../shared/store/store';

const DIALOGS: Record<string, ComponentType<{ onClose: () => void }>> = {
  chartData: ChartDataDialog,
  slideSize: SlideSizeDialog,
  find: FindDialog,
  footers: FootersDialog,
  link: LinkDialog,
  renameLayout: RenameLayoutDialog,
};

export function DialogHost() {
  const store = useSlidesApi();
  const name = useSlides((state) => state.dialog);
  const Shown = name ? DIALOGS[name] : undefined;
  return Shown ? <Shown key={name} onClose={() => store.getState().set({ dialog: null })} /> : null;
}
