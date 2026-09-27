/**
 * Shows the Studio dialog the store asks for. Each dialog is keyed by what
 * it edits, so opening another starts fresh.
 */
import { useCallback } from 'react';

import { useStudio } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { AdjustmentDialog } from './AdjustmentDialog';
import { FilterDialog } from './FilterDialog';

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
    default:
      return null;
  }
}
