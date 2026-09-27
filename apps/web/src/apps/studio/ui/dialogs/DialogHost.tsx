/**
 * Shows the Studio dialog the store asks for. Each dialog is keyed by what
 * it edits, so opening another starts fresh.
 */
import { useCallback } from 'react';

import { useStudio } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { AdjustmentDialog } from './AdjustmentDialog';
import { FilterDialog } from './FilterDialog';
import { LayerStyleDialog } from './LayerStyleDialog';
import { ExportDialog, NewDocumentDialog } from './file-dialogs';
import { FillDialog, StrokeDialog } from './paint-dialogs';
import { ColorPickerDialog } from './ColorPickerDialog';
import { ColorRangeDialog, ModifySelectionDialog } from './selection-dialogs';
import { CanvasSizeDialog, ImageSizeDialog, RotateDialog } from './size-dialogs';

export function DialogHost({ api }: { api: ToolApi }) {
  const dialog = useStudio((s) => s.dialog);
  const close = useCallback(() => api.store.getState().set({ dialog: null }), [api]);
  if (!dialog) return null;
  switch (dialog.kind) {
    case 'adjustment':
      return (
        <AdjustmentDialog
          key={dialog.adjustment}
          api={api}
          kind={dialog.adjustment}
          onClose={close}
        />
      );
    case 'filter':
      return <FilterDialog key={dialog.id} api={api} id={dialog.id} onClose={close} />;
    case 'new-document':
      return <NewDocumentDialog api={api} onClose={close} />;
    case 'export':
      return <ExportDialog api={api} onClose={close} />;
    case 'image-size':
      return <ImageSizeDialog api={api} onClose={close} />;
    case 'canvas-size':
      return <CanvasSizeDialog api={api} onClose={close} />;
    case 'rotate':
      return <RotateDialog api={api} onClose={close} />;
    case 'fill':
      return <FillDialog api={api} onClose={close} />;
    case 'stroke':
      return <StrokeDialog api={api} onClose={close} />;
    case 'modify-selection':
      return <ModifySelectionDialog key={dialog.op} api={api} op={dialog.op} onClose={close} />;
    case 'color-range':
      return <ColorRangeDialog api={api} onClose={close} />;
    case 'color':
      return (
        <ColorPickerDialog key={dialog.target} api={api} target={dialog.target} onClose={close} />
      );
    case 'layer-style':
      return (
        <LayerStyleDialog key={dialog.layerId} api={api} layerId={dialog.layerId} onClose={close} />
      );
    default:
      return null;
  }
}
