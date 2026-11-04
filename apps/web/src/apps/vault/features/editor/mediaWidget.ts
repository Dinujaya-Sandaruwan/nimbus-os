import { WidgetType, type EditorView } from '@codemirror/view';

import { loadMedia, type LoadedMedia, type MediaKind } from '../../shared/media';
import { fileName } from '../../shared/resolve';

import { editorEnv, type EditorEnv } from './env';

const holds = new WeakMap<EditorView, Map<string, Promise<LoadedMedia | null>>>();

/** Hands back an editor's media addresses when it closes. */
export function releaseMedia(view: EditorView): void {
  const hold = holds.get(view);
  if (!hold) return;
  holds.delete(view);
  for (const reading of hold.values()) void reading.then((media) => media?.release());
}

/** Once for each file, as a widget is drawn again whenever the caret comes and goes. */
function mediaFor(view: EditorView, env: EditorEnv, rel: string) {
  let hold = holds.get(view);
  if (!hold) {
    hold = new Map();
    holds.set(view, hold);
  }
  let reading = hold.get(rel);
  if (!reading) {
    reading = loadMedia(env.io, `${env.root}/${rel}`);
    hold.set(rel, reading);
  }
  return reading;
}

const ESTIMATED_HEIGHT: Record<MediaKind, number> = { audio: 62, video: 240 };

/** Sound or video from the vault in the browser's own player, in live preview. */
export class MediaWidget extends WidgetType {
  constructor(
    readonly rel: string,
    readonly kind: MediaKind,
    readonly name: string,
    readonly width: number | null,
  ) {
    super();
  }
  override eq(other: MediaWidget) {
    return other.rel === this.rel && other.name === this.name && other.width === this.width;
  }
  /** Can't be played here, so a chip that opens it, which the editor's click handling knows. */
  private chip() {
    const chip = document.createElement('span');
    chip.className = 'cm-vAttachment';
    chip.textContent = fileName(this.rel);
    chip.dataset.openRel = this.rel;
    return chip;
  }
  private player(url: string, whenFailed: (chip: HTMLElement) => void) {
    const player = document.createElement(this.kind);
    player.controls = true;
    player.preload = 'metadata';
    player.setAttribute('aria-label', this.name);
    player.addEventListener('error', () => whenFailed(this.chip()), { once: true });
    player.src = url;
    if (player instanceof HTMLVideoElement) {
      player.className = 'cm-vVideo';
      player.playsInline = true;
      if (this.width) player.width = this.width;
      // Video speed extensions put their panel in the element above a video's parent. Without
      // this frame that's the editor's line: it reads the panel as typing, draws the line again
      // and makes a new video, which gets a new panel, and the page never comes back.
      const frame = document.createElement('span');
      frame.className = 'cm-vVideoFrame';
      frame.append(player);
      return frame;
    }
    player.className = 'cm-vAudio';
    const box = document.createElement('span');
    box.className = 'cm-vAudioBox';
    const name = document.createElement('span');
    name.className = 'cm-vMediaName';
    name.textContent = this.name;
    box.append(name, player);
    return box;
  }
  toDOM(view: EditorView) {
    const holder = document.createElement('span');
    holder.className = 'cm-vMedia';
    const pending = document.createElement('span');
    pending.className = 'cm-vImagePending';
    pending.style.minHeight = this.kind === 'audio' ? '54px' : '180px';
    pending.setAttribute('role', 'status');
    pending.setAttribute('aria-label', `Loading ${this.name}`);
    holder.append(pending);
    const env = view.state.facet(editorEnv).current;
    if (!env) return holder;
    void mediaFor(view, env, this.rel).then((media) => {
      const show = (shown: HTMLElement) => {
        holder.replaceChildren(shown);
        view.requestMeasure();
      };
      show(media ? this.player(media.url, show) : this.chip());
    });
    return holder;
  }
  override get estimatedHeight() {
    return ESTIMATED_HEIGHT[this.kind];
  }
  /** The player keeps its own clicks and drags; a chip's clicks are the editor's to handle. */
  override ignoreEvent(event: Event) {
    return event.target instanceof Element && event.target.closest('.cm-vAttachment') === null;
  }
}
