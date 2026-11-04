// What the music pack decides about a song, apart from any file system.

export const AUDIO_FILE = /\.(?:mp3|m4a|aac|flac|ogg|opus|wav)$/i;

/** What a download site puts in front of the name. */
const SITE_PREFIX = /^(?:y2mate\.(?:com|is)|ytmp3\.[a-z]+|savefrom\.net)\s*-\s*/i;

/** The name a song goes by in ~/Music, without the site it was saved from. */
export function tidyName(name) {
  return name.replace(SITE_PREFIX, '').trim();
}

/**
 * The files worth keeping, each with the name it goes by: a song saved twice counts once,
 * under its shorter name ("Mix.mp3", not "Mix 1.mp3"), and two different songs with one
 * name both stay. `files` are `{ name, hash }`, in order.
 */
export function chooseSongs(files) {
  const byHash = new Map();
  for (const file of files) {
    const held = byHash.get(file.hash);
    if (!held || file.name.length < held.name.length) byHash.set(file.hash, file);
  }
  const names = new Set();
  const chosen = [];
  for (const file of byHash.values()) {
    const tidy = tidyName(file.name);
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
