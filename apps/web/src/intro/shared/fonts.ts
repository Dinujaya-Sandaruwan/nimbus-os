import '@fontsource/caveat/600.css';
import '@fontsource/caveat/700.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';

const FACES = [
  '600 32px "Caveat"',
  '700 32px "Caveat"',
  '400 32px "Inter Variable"',
  '600 32px "Inter Variable"',
  '700 32px "Inter Variable"',
  '800 32px "Inter Variable"',
  '500 32px "JetBrains Mono Variable"',
];

/**
 * Canvas text only uses a web font once it has loaded, so textures that draw
 * text must wait for this. Gives up after `timeoutMs` and falls back to
 * system fonts rather than holding the room hostage.
 */
export async function loadFonts(timeoutMs = 4000): Promise<void> {
  const load = Promise.all(FACES.map((face) => document.fonts.load(face))).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
  await Promise.race([load, timeout]);
}
