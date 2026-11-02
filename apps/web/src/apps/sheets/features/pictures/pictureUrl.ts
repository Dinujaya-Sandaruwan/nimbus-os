import type { SheetPicture } from '../../shared/model/pictures';

const urls = new WeakMap<Uint8Array, string>();

/**
 * A picture's bytes as a data URL, remembered for as long as the bytes live.
 * A data URL rather than a blob one, since a printed page or a PDF is drawn
 * from a copy of the page where only a URL that holds its own data is sure to load.
 */
export function pictureUrl(picture: Pick<SheetPicture, 'data' | 'mime'>): string {
  const known = urls.get(picture.data);
  if (known) return known;
  let binary = '';
  const STEP = 0x8000;
  for (let at = 0; at < picture.data.length; at += STEP)
    binary += String.fromCharCode(...picture.data.subarray(at, at + STEP));
  const url = `data:${picture.mime};base64,${btoa(binary)}`;
  urls.set(picture.data, url);
  return url;
}
