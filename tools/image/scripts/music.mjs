// What the music pack decides about a song, apart from any file system.

export const AUDIO_FILE = /\.(?:mp3|m4a|aac|flac|ogg|opus|wav)$/i;

/** What a download site puts in front of the name. */
const SITE_PREFIX = /^(?:y2mate\.(?:com|is)|ytmp3\.[a-z]+|savefrom\.net)\s*-\s*/i;

/** What a video's title says about the video, which means nothing for a song. */
const VIDEO_NOTE = /\s*[([](?:official\s+)?(?:music\s+|lyrics?\s+)?(?:video|audio)[)\]]/gi;

/** The name a song goes by in ~/Music, without the site it was saved from. */
export function tidyName(name) {
  return name
    .replace(SITE_PREFIX, '')
    .replace(VIDEO_NOTE, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+(\.[^.]+)$/, '$1')
    .trim();
}

/**
 * The files worth keeping, each with the name it goes by: a song saved twice counts once,
 * under its shorter name ("Mix.mp3", not "Mix 1.mp3"), and two different songs with one
 * name both stay. `files` are `{ name, hash }`, in order. `properNames` gives a song's proper name,
 * by its file name without the extension, where the file name has lost it.
 */
export function chooseSongs(files, properNames = {}) {
  const byHash = new Map();
  for (const file of files) {
    const held = byHash.get(file.hash);
    if (!held || file.name.length < held.name.length) byHash.set(file.hash, file);
  }
  const names = new Set();
  const chosen = [];
  for (const file of byHash.values()) {
    const lastDot = file.name.lastIndexOf('.');
    const proper = properNames[file.name.slice(0, lastDot)];
    if (proper?.includes('/')) throw new Error(`A song's name can't hold a slash: ${proper}`);
    const tidy = proper ? `${proper}${file.name.slice(lastDot)}` : tidyName(file.name);
    const dot = tidy.lastIndexOf('.');
    let name = tidy;
    for (let copy = 2; names.has(name.toLowerCase()); copy++) {
      name = `${tidy.slice(0, dot)} (${copy})${tidy.slice(dot)}`;
    }
    names.add(name.toLowerCase());
    chosen.push({ ...file, name });
  }
  return chosen;
}
