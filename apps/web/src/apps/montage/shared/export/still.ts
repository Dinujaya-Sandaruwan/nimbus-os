/** Export Frame: the sequence's picture at one frame, full size, as a PNG or JPEG. */
import type { Project, Sequence } from '../model/types';
import { Compositor } from '../render/compositor';
import { renderFrame } from '../render/renderer';

export type StillFormat = 'png' | 'jpeg';

export async function exportStill(
  project: Project,
  sequence: Sequence,
  frame: number,
  format: StillFormat,
): Promise<Blob> {
  const canvas = new OffscreenCanvas(sequence.width, sequence.height);
  const compositor = new Compositor(canvas);
  try {
    const picture = await renderFrame(compositor, { project, sequence, frame, scale: 1 }, 'still');
    compositor.present(picture);
    compositor.release(picture);
    return await canvas.convertToBlob({ type: `image/${format}`, quality: 0.95 });
  } finally {
    compositor.dispose();
  }
}
