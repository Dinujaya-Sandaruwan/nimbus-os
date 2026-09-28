/** What stills are called when they're exported. */

/** A still's file name: the sequence and its timecode, safe on any disk. */
export function stillName(sequenceName: string, timecode: string, extension: string): string {
  const base = `${sequenceName} ${timecode}`.replace(/[\\/:;*?"<>|]+/g, '-').trim();
  return `${base}.${extension}`;
}
