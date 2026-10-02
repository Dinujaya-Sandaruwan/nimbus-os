import { Grid3x3, Search, ZoomIn } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { zoomToSelection } from '../../shared/store/view';

/**
 * View > Zoom: the Zoom dialog, 100%, and Zoom to Selection, which fits
 * the selected cells to the window. `dialog` names the Zoom dialog, which
 * the status bar owns.
 */
export function ZoomGroup({ dialog }: { dialog: string }) {
  const store = useSheetsStore();
  const zoom = useSheets((state) => activeSheetOf(state).zoom);
  const done = () => store.getState().focus();
  return (
    <>
      <RibbonButton
        label="Zoom"
        icon={<ZoomIn size={22} />}
        size="large"
        tip="Zoom to a magnification that suits you."
        onClick={() => store.getState().openDialog(dialog)}
      />
      <RibbonButton
        label="100%"
        icon={<Search size={22} />}
        size="large"
        disabled={zoom === 100}
        tip="Zoom the sheet to 100%."
        onClick={() => {
          store.getState().setZoom(100);
          done();
        }}
      />
      <RibbonButton
        label="Zoom to Selection"
        icon={<Grid3x3 size={22} />}
        size="large"
        tip="Zoom so the selected cells fill the window."
        onClick={() => {
          zoomToSelection(store);
          done();
        }}
      />
    </>
  );
}
