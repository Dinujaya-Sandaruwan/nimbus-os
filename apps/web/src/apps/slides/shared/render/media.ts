import type { Media } from '../model/types';

const urls = new WeakMap<Media, string>();

/** A URL the page can draw a picture from, made once per picture. */
export function mediaUrl(media: Media | undefined): string {
  if (!media) return '';
  const known = urls.get(media);
  if (known) return known;
  if (typeof URL.createObjectURL !== 'function') return '';
  const url = URL.createObjectURL(new Blob([media.bytes as BlobPart], { type: media.mime }));
  urls.set(media, url);
  return url;
}
