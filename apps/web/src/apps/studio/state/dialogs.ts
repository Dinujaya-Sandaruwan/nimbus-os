/**
 * Studio's own dialogs: the ones that need live previews or pictures,
 * which the system's message dialogs can't show.
 */
import type { AdjustmentKind } from '../engine/adjustments';

export type SelectionModify = 'feather' | 'expand' | 'contract' | 'border' | 'smooth';

export type StudioDialog =
  | { kind: 'new-document' }
  | { kind: 'image-size' }
  | { kind: 'canvas-size' }
  | { kind: 'rotate' }
  | { kind: 'adjustment'; adjustment: AdjustmentKind }
  | { kind: 'filter'; id: string }
  | { kind: 'layer-style'; layerId: string }
  | { kind: 'fill' }
  | { kind: 'stroke' }
  | { kind: 'modify-selection'; op: SelectionModify }
  | { kind: 'color-range' }
  | { kind: 'color'; target: 'foreground' | 'background' }
  | { kind: 'export' };
