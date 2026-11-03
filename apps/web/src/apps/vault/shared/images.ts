const TYPES: Record<string, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  avif: 'image/avif',
};

const extensionOf = (path: string) => path.split('.').pop()?.toLowerCase() ?? '';

export const isImagePath = (path: string) => extensionOf(path) in TYPES;

/** The type a Blob needs for the browser to draw the image, SVG above all. */
export const imageType = (path: string) => TYPES[extensionOf(path)] ?? '';
