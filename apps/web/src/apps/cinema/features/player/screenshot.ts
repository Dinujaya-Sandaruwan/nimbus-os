import { fs } from '@/system/fs';
import { join } from '@/system/fs/paths';

import { clock } from '../../shared/time';

/**
 * Saves the frame showing to ~/Pictures and says where it went. It's the film's own frame: the
 * picture controls are CSS on the element (see pictureLook.ts), so it has none of them.
 */
export async function saveFrame(video: HTMLVideoElement, title: string): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context || canvas.width === 0) throw new Error('There is no picture to save yet.');
  context.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The picture could not be made.');

  const folder = join(fs.home(), 'Pictures');
  try {
    await fs.mkdir(folder);
  } catch {
    // It's there already.
  }
  const stamp = clock(video.currentTime).replaceAll(':', '.');
  const name = `${title} ${stamp}.png`;
  await fs.write(join(folder, name), new Uint8Array(await blob.arrayBuffer()));
  return name;
}
