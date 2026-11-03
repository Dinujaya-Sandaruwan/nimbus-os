// The choices behind the films pack, kept apart from pack-videos.mjs so they can be tested.

/**
 * The picture inside a frame with black bars baked in, from what ffmpeg's cropdetect printed.
 * A dark scene looks like nothing but bars, so the tallest box seen across samples is the
 * picture. Null when there are no bars worth cutting, or no box that could be the whole picture.
 */
export function pictureBox(log, width, height) {
  const boxes = [...log.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)].map((found) => ({
    width: Number(found[1]),
    height: Number(found[2]),
    x: Number(found[3]),
    y: Number(found[4]),
  }));
  const whole = boxes.filter((box) => box.width >= width * 0.9);
  if (whole.length === 0) return null;
  const tallest = whole.reduce((best, box) => (box.height > best.height ? box : best));
  if (tallest.height >= height * 0.98 || tallest.height < height * 0.5) return null;
  return { ...tallest, x: 0, width };
}

/** Types a browser may play straight from the server, so they're stored as they are. */
export const VIDEO_FILE = /\.(mkv|mp4|m4v|webm|mov)$/i;

/** One small picture every so often, ten across and ten down on a sheet, for the seek bar. */
export const PREVIEW = { interval: 10, cols: 10, rows: 10, width: 160 };

/** A release's name down to what a person calls it: "Some.Film.2016.1080p.x264.mkv" is "Some Film (2016)". */
export function cleanTitle(fileName) {
  const stem = fileName.replace(VIDEO_FILE, '');
  // A year at the very start is the film's name: "1917" is not a film from 1917 called nothing.
  const year = [...stem.matchAll(/[\s.([_-]((?:19|20)\d{2})(?=$|[\s.)\]_-])/g)][0];
  const words = (text) => text.replace(/[._]+/g, ' ').trim();
  if (!year) return words(stem);
  const name = words(stem.slice(0, year.index)).replace(/[\s([-]+$/, '');
  return name ? `${name} (${year[1]})` : words(stem);
}

/** "Some Film (2016)" as a title and a year, for looking up its poster. */
export function splitTitle(title) {
  const match = /^(.*) \((\d{4})\)$/.exec(title);
  return match ? { name: match[1], year: Number(match[2]) } : { name: title, year: null };
}

/** How many sheets of small pictures a film of this length takes. */
export function previewSheets(duration, { interval, cols, rows } = PREVIEW) {
  return Math.max(1, Math.ceil(Math.ceil(duration / interval) / (cols * rows)));
}

/** ffprobe's chapters, as titled start times. Untitled ones get a number. */
export function chaptersFrom(probe) {
  return (probe.chapters ?? []).map((chapter, index) => ({
    title: chapter.tags?.title?.trim() || `Chapter ${index + 1}`,
    start: Number(chapter.start_time),
  }));
}

/** ffprobe's picture and length, for the player to know before anything loads. */
export function filmFacts(probe) {
  const picture = probe.streams?.find((stream) => stream.codec_type === 'video');
  return {
    duration: Number(probe.format?.duration ?? picture?.duration ?? 0),
    width: picture?.width ?? 0,
    height: picture?.height ?? 0,
    codec: picture?.codec_name ?? '',
  };
}

const plain = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The poster URL among iTunes results, for this title and year only. A near miss is no poster. */
export function posterFrom(results, title) {
  const { name, year } = splitTitle(title);
  const hit = results.find(
    (result) =>
      plain(result.trackName ?? '') === plain(name) &&
      (year === null || Math.abs(Number(result.releaseDate?.slice(0, 4)) - year) <= 1),
  );
  return hit?.artworkUrl100?.replace('100x100bb', '600x600bb') ?? null;
}

/** The Wikipedia pages a film might be on, most exact first. Names alone are often something else. */
export function wikipediaPages(title) {
  const { name, year } = splitTitle(title);
  const pages = year === null ? [] : [`${name} (${year} film)`];
  return [...pages, `${name} (film)`, name].map((page) => page.replaceAll(' ', '_'));
}

/**
 * The picture from a Wikipedia page summary, if the page is about this film from about this year.
 * Some pages show a wide title card, which a tall poster card would crop to nothing much.
 */
export function posterFromWikipedia(summary, title) {
  const { year } = splitTitle(title);
  const about = summary?.description ?? '';
  if (!/\bfilm\b/i.test(about)) return null;
  const said = /\b(19|20)\d{2}\b/.exec(about);
  if (year !== null && said && Math.abs(Number(said[0]) - year) > 1) return null;
  const image = summary.originalimage;
  return image && image.height > image.width ? image.source : null;
}
