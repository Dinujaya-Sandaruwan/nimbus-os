import { dismiss, poke } from '@/apps/saano/features/director/director';
import { Stage } from '@/apps/saano/features/stage/Stage';

/** Saano on the desktop, whenever he is visiting. */
export function SaanoLayer() {
  return <Stage onPoke={poke} onDismiss={dismiss} />;
}
