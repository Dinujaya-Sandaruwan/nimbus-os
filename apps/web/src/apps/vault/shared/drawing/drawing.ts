/**
 * What came of drawing a formula or a diagram: markup to show, or why there isn't any, in a
 * plain sentence. `detail` is the drawing code's own account, for whoever wants it.
 */
export type Drawing = { html: string } | { error: string; detail?: string };

const DROPPED = 'script,iframe,object,embed,link,meta,base,form,audio,video';
const SAFE_ADDRESS = /^(#|https?:|data:image\/(png|jpe?g|gif|webp);)/i;

/**
 * Takes anything that could run or leave the page out of drawn markup. KaTeX and Mermaid are
 * set up not to produce any, but what they draw comes from whatever a note's file contains.
 */
export function cleanDrawing(html: string): string {
  const { body } = new DOMParser().parseFromString(`<body>${html}`, 'text/html');
  for (const dropped of body.querySelectorAll(DROPPED)) dropped.remove();
  // A link drawn in a diagram would take the whole tab with it, and the desktop with that.
  for (const link of body.querySelectorAll('a')) {
    for (const { name } of [...link.attributes]) {
      if (name.toLowerCase().endsWith('href')) link.removeAttribute(name);
    }
  }
  for (const element of body.querySelectorAll('*')) {
    for (const { name, value } of [...element.attributes]) {
      const plain = name.toLowerCase();
      const isAddress = plain === 'href' || plain === 'src' || plain.endsWith(':href');
      if (plain.startsWith('on') || (isAddress && !SAFE_ADDRESS.test(value.trim()))) {
        element.removeAttribute(name);
      }
    }
  }
  return body.innerHTML;
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const COULD_NOT_LOAD = 'Its drawing code couldn’t be loaded. Check the connection and try again.';

/**
 * Drawings already made, so a block coming back into view is there at once and its height
 * doesn't settle twice. A failure to load the code isn't kept, so it can be tried again.
 */
export class DrawingCache {
  private readonly done = new Map<string, Drawing>();
  private readonly going = new Map<string, Promise<Drawing>>();

  constructor(private readonly most: number) {}

  peek(key: string): Drawing | null {
    return this.done.get(key) ?? null;
  }

  get(key: string, draw: () => Promise<Drawing>): Promise<Drawing> {
    const done = this.done.get(key);
    if (done) return Promise.resolve(done);
    const going = this.going.get(key);
    if (going) return going;
    const drawing = draw()
      .then((result) => {
        this.done.set(key, result);
        if (this.done.size > this.most) {
          for (const oldest of this.done.keys()) {
            this.done.delete(oldest);
            break;
          }
        }
        return result;
      })
      .catch((): Drawing => ({ error: COULD_NOT_LOAD }))
      .finally(() => this.going.delete(key));
    this.going.set(key, drawing);
    return drawing;
  }
}
