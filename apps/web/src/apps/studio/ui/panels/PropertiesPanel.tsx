/**
 * The Properties panel: settings for whatever is selected. An adjustment
 * or fill layer shows its settings, type its character settings, a mask
 * its density and feather, a pixel layer its place, and with nothing
 * selected, the document.
 */
import { ADJUSTMENT_NAMES } from '../../engine/adjustments';
import type { Layer } from '../../engine/document';
import { activeLayer, useStudio } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import {
  AdjustmentProperties,
  DocumentProperties,
  FillProperties,
  MaskProperties,
  TextProperties,
  TransformProperties,
} from './property-sections';
import styles from './Properties.module.css';

function title(layer: Layer, mask: boolean): string {
  if (mask) return 'Layer Mask';
  switch (layer.kind) {
    case 'adjustment':
      return ADJUSTMENT_NAMES[layer.adjustment.kind];
    case 'fill':
      return layer.fill.type === 'color' ? 'Solid Color' : 'Gradient Fill';
    case 'text':
      return 'Type Layer';
    case 'shape':
      return 'Shape Layer';
    case 'group':
      return 'Group';
    default:
      return 'Pixel Layer';
  }
}

export function PropertiesPanel({ api }: { api: ToolApi }) {
  const layer = useStudio(activeLayer);
  const doc = useStudio((s) => s.doc);
  const editMask = useStudio((s) => s.editMask);
  const mask = editMask ? (layer?.mask ?? null) : null;

  if (!layer) {
    return (
      <div className={styles.properties}>
        <h3 className={styles.propertyTitle}>Document</h3>
        <DocumentProperties api={api} doc={doc} />
      </div>
    );
  }

  return (
    <div className={styles.properties}>
      <h3 className={styles.propertyTitle}>{title(layer, !!mask)}</h3>
      {mask ? (
        <MaskProperties api={api} layer={layer} mask={mask} />
      ) : (
        <>
          {layer.kind === 'adjustment' && (
            <AdjustmentProperties key={layer.id} api={api} layer={layer} />
          )}
          {layer.kind === 'fill' && <FillProperties api={api} layer={layer} />}
          {layer.kind === 'text' && <TextProperties key={layer.id} api={api} layer={layer} />}
          <TransformProperties api={api} layer={layer} />
          {layer.kind === 'group' && (
            <p className={styles.propertyNote}>
              {layer.children.length} {layer.children.length === 1 ? 'layer' : 'layers'}
            </p>
          )}
        </>
      )}
    </div>
  );
}
