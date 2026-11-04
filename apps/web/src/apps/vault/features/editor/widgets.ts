import { WidgetType, type EditorView } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, TransactionSpec } from '@codemirror/state';

import { imageType, isImagePath } from '../../shared/images';
import { mediaKind } from '../../shared/media';
import { sliceBlock, sliceHeading } from '../../shared/markdown/blocks';
import { imageSize, parseInline, plainText, type NoteRef } from '../../shared/markdown/inline';
import { fileName, isNote, noteTitle } from '../../shared/resolve';

import { editorEnv, type EditorEnv } from './env';
import { MediaWidget } from './mediaWidget';

const COPIED_MS = 1400;
const PREVIEW_LINES = 6;

/** Lucide's copy and check, as markup because widgets are plain DOM. */
const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const COPY_ICON = svg(
  '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
);
const CHECK_ICON = svg('<path d="M20 6 9 17l-5-5"/>');

export class BulletWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-vBullet';
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }
}

/** The arrow between a note and its heading, standing in for "#". */
export class PlaceWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const arrow = document.createElement('span');
    arrow.textContent = ' › ';
    return arrow;
  }
}

/** The change that ticks or unticks the task on the line holding `pos`. */
export function toggleTaskAt(state: EditorState, pos: number): TransactionSpec | null {
  const line = state.doc.lineAt(pos);
  const match = /^\s*(?:>\s?)*(?:[-*+]|\d+[.)])\s+\[(.)\]/.exec(line.text);
  if (!match) return null;
  const at = line.from + match[0].length - 2;
  return {
    changes: { from: at, to: at + 1, insert: match[1] === ' ' ? 'x' : ' ' },
    userEvent: 'input.toggle',
  };
}

export const isDoneMark = (mark: string) => mark.toLowerCase() === 'x';

export class CheckboxWidget extends WidgetType {
  /** The character between the task's brackets. */
  constructor(readonly mark: string) {
    super();
  }
  override eq(other: CheckboxWidget) {
    return other.mark === this.mark;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-vCheckbox';
    const done = isDoneMark(this.mark);
    box.checked = done;
    box.indeterminate = this.mark === '/';
    box.tabIndex = -1;
    // A task under way, or marked some other way, isn't a finished one.
    if (!done && this.mark !== ' ') box.dataset.mark = this.mark;
    box.setAttribute('aria-label', done ? 'Done' : this.mark === ' ' ? 'To do' : 'Under way');
    // Keeps the caret where it is, so ticking a task doesn't unpack its line.
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('click', (event) => {
      event.preventDefault();
      const change = toggleTaskAt(view.state, view.posAtDOM(box));
      if (change) view.dispatch(change);
    });
    return box;
  }
  override ignoreEvent() {
    return true;
  }
}

/** The text of the fenced block starting on the line holding `pos`. */
export function fencedTextAt(state: EditorState, pos: number): string | null {
  const line = state.doc.lineAt(pos);
  let text: string | null = null;
  syntaxTree(state).iterate({
    from: line.from,
    to: line.to,
    enter(node) {
      if (node.name !== 'FencedCode') return;
      const code = node.node.getChild('CodeText');
      text = code ? state.doc.sliceString(code.from, code.to) : '';
      return false;
    },
  });
  return text;
}

/** The head of a code block: its language and a copy button, as the reader has. */
export class CodeBarWidget extends WidgetType {
  constructor(readonly language: string) {
    super();
  }
  override eq(other: CodeBarWidget) {
    return other.language === this.language;
  }
  toDOM(view: EditorView) {
    const bar = document.createElement('span');
    bar.className = 'cm-vCodeBar';
    const language = document.createElement('span');
    language.textContent = this.language;
    const actions = document.createElement('span');
    actions.className = 'cm-vCodeActions';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'cm-vCopy';
    copy.setAttribute('aria-label', 'Copy code');
    copy.innerHTML = COPY_ICON;
    let timer: ReturnType<typeof setTimeout> | undefined;
    copy.addEventListener('mousedown', (event) => event.preventDefault());
    copy.addEventListener('click', () => {
      const text = fencedTextAt(view.state, view.posAtDOM(bar));
      if (text === null) return;
      void navigator.clipboard.writeText(text).then(() => {
        status.textContent = 'Copied';
        copy.innerHTML = CHECK_ICON;
        clearTimeout(timer);
        timer = setTimeout(() => {
          status.textContent = '';
          copy.innerHTML = COPY_ICON;
        }, COPIED_MS);
      });
    });
    actions.append(status, copy);
    bar.append(language, actions);
    return bar;
  }
  override ignoreEvent() {
    return true;
  }
}

interface HeldImage {
  url: string;
  width: number;
  height: number;
}

interface ImageHold {
  ready: Map<string, HeldImage>;
  reading: Map<string, Promise<HeldImage | null>>;
}

const holds = new WeakMap<EditorView, ImageHold>();

function holdOf(view: EditorView): ImageHold {
  let hold = holds.get(view);
  if (!hold) {
    hold = { ready: new Map(), reading: new Map() };
    holds.set(view, hold);
  }
  return hold;
}

/** Hands back an editor's image URLs when it closes. */
export function releaseImages(view: EditorView): void {
  const hold = holds.get(view);
  if (!hold) return;
  for (const image of hold.ready.values()) URL.revokeObjectURL(image.url);
  holds.delete(view);
}

function readImage(view: EditorView, env: EditorEnv, rel: string): Promise<HeldImage | null> {
  const hold = holdOf(view);
  const known = hold.reading.get(rel);
  if (known) return known;
  const reading = (async () => {
    const data = await env.io.read(`${env.root}/${rel}`);
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: imageType(rel) }));
    // Knowing the size lets the same image redraw at once, with nothing shifting.
    const probe = new Image();
    probe.src = url;
    await probe.decode().catch(() => undefined);
    const held = { url, width: probe.naturalWidth, height: probe.naturalHeight };
    if (holds.get(view) === hold) hold.ready.set(rel, held);
    else URL.revokeObjectURL(url);
    return held;
  })().catch(() => null);
  hold.reading.set(rel, reading);
  return reading;
}

const note = (className: string, text: string) => {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
};

function sized(image: HTMLImageElement, width: number | null, height: number | null) {
  if (width) image.width = width;
  if (height) image.height = height;
}

/** An image held in the vault, read when it's first drawn. */
export class VaultImageWidget extends WidgetType {
  constructor(
    readonly rel: string,
    readonly alt: string,
    readonly width: number | null,
    readonly height: number | null,
  ) {
    super();
  }
  override eq(other: VaultImageWidget) {
    return (
      other.rel === this.rel &&
      other.alt === this.alt &&
      other.width === this.width &&
      other.height === this.height
    );
  }
  private image(held: HeldImage) {
    const image = document.createElement('img');
    image.className = 'cm-vImage';
    image.alt = this.alt;
    image.src = held.url;
    image.width = this.width ?? held.width;
    if (this.height) image.height = this.height;
    else if (this.width) image.style.height = 'auto';
    else image.height = held.height;
    return image;
  }
  toDOM(view: EditorView) {
    // The frame stays put while what's in it changes. Swapping the widget's own root reads to the
    // editor as the embed's text being deleted, and autosave then writes that to the file.
    const frame = document.createElement('span');
    frame.className = 'cm-vImageFrame';
    const held = holdOf(view).ready.get(this.rel);
    if (held) {
      frame.append(this.image(held));
      return frame;
    }
    const placeholder = document.createElement('span');
    placeholder.className = 'cm-vImagePending';
    placeholder.setAttribute('role', 'status');
    placeholder.setAttribute('aria-label', `Loading ${this.alt || this.rel}`);
    frame.append(placeholder);
    const env = view.state.facet(editorEnv).current;
    if (!env) return frame;
    void readImage(view, env, this.rel).then((loaded) => {
      frame.replaceChildren(
        loaded ? this.image(loaded) : note('cm-vMissing', `Couldn’t load ${this.alt || this.rel}`),
      );
      view.requestMeasure();
    });
    return frame;
  }
  override get estimatedHeight() {
    return this.height ?? 180;
  }
  override ignoreEvent() {
    return false;
  }
}

export class WebImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string,
    readonly width: number | null,
    readonly height: number | null,
  ) {
    super();
  }
  override eq(other: WebImageWidget) {
    return (
      other.src === this.src &&
      other.alt === this.alt &&
      other.width === this.width &&
      other.height === this.height
    );
  }
  toDOM(view: EditorView) {
    const image = document.createElement('img');
    image.className = 'cm-vImage';
    image.alt = this.alt;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    sized(image, this.width, this.height);
    image.addEventListener('load', () => view.requestMeasure(), { once: true });
    image.src = this.src;
    return image;
  }
  override ignoreEvent() {
    return false;
  }
}

/** Text in place of an embed or image that can't be shown. */
export class NoteTextWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly className: string,
    readonly target: string | null = null,
  ) {
    super();
  }
  override eq(other: NoteTextWidget) {
    return (
      other.text === this.text && other.className === this.className && other.target === this.target
    );
  }
  toDOM() {
    const element = note(this.className, this.text);
    if (this.target !== null) element.dataset.noteTarget = this.target;
    return element;
  }
  override ignoreEvent() {
    return false;
  }
}

/** A file that can't be drawn in a note: a chip that opens it. */
export class AttachmentWidget extends WidgetType {
  constructor(readonly rel: string) {
    super();
  }
  override eq(other: AttachmentWidget) {
    return other.rel === this.rel;
  }
  toDOM() {
    const chip = note('cm-vAttachment', fileName(this.rel));
    chip.dataset.openRel = this.rel;
    return chip;
  }
  override ignoreEvent() {
    return false;
  }
}

/** A quiet, plain preview of another note. The reader draws embeds in full; typing here shouldn't pay for that. */
export class NoteEmbedWidget extends WidgetType {
  constructor(
    readonly ref: NoteRef,
    readonly title: string,
    readonly preview: string | null,
  ) {
    super();
  }
  override eq(other: NoteEmbedWidget) {
    return (
      other.title === this.title &&
      other.preview === this.preview &&
      other.ref.target === this.ref.target &&
      other.ref.heading === this.ref.heading &&
      other.ref.block === this.ref.block
    );
  }
  toDOM() {
    const card = document.createElement('span');
    card.className = 'cm-vEmbed';
    const title = note('cm-vEmbedTitle cm-vWiki', this.title);
    title.dataset.noteTarget = this.ref.target;
    if (this.ref.heading) title.dataset.noteHeading = this.ref.heading;
    if (this.ref.block) title.dataset.noteBlock = this.ref.block;
    card.append(title);
    if (this.preview) card.append(note('cm-vEmbedBody', this.preview));
    return card;
  }
  override ignoreEvent() {
    return false;
  }
}

/** The first few lines of a note or part of one, as plain text. */
export function embedPreview(source: string | null, ref: NoteRef): string | null {
  if (source === null) return null;
  const part = ref.heading
    ? sliceHeading(source, ref.heading)
    : ref.block
      ? sliceBlock(source, ref.block)
      : source.replace(/^---\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/, '');
  if (part === null) return null;
  return part
    .split('\n')
    .map((line) => line.replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/, '').trim())
    .filter((line) => line && !line.startsWith('```'))
    .slice(0, PREVIEW_LINES)
    .map((line) => plainText(parseInline(line)))
    .join('\n');
}

/** The widget for a ![[ ]] embed, whatever it turns out to point at. */
export function embedWidget(env: EditorEnv | null, ref: NoteRef): WidgetType {
  const place = ref.heading ?? (ref.block ? `^${ref.block}` : null);
  const label = ref.alias ?? (place ? `${ref.target} › ${place}` : ref.target);
  const to = env?.resolve(ref.target) ?? null;
  if (!to) {
    if (env?.listed) return new NoteTextWidget(label, 'cm-vMissing cm-vUnresolved', ref.target);
    if (isImagePath(ref.target)) return new NoteTextWidget(label, 'cm-vMissing');
    return new NoteTextWidget(label, 'cm-vEmbedPlain', ref.target);
  }
  if (isImagePath(to)) {
    const size = imageSize(ref.alias ?? '');
    const alt = size ? '' : (ref.alias ?? '');
    return new VaultImageWidget(to, alt, size?.width ?? null, size?.height ?? null);
  }
  if (isNote(to)) {
    const title = ref.alias ?? (place ? `${noteTitle(to)} › ${place}` : noteTitle(to));
    return new NoteEmbedWidget(ref, title, embedPreview(env?.index.textOf(to) ?? null, ref));
  }
  const kind = mediaKind(to);
  if (kind) {
    const size = imageSize(ref.alias ?? '');
    const name = size ? fileName(to) : (ref.alias ?? fileName(to));
    return new MediaWidget(to, kind, name, size?.width ?? null);
  }
  return new AttachmentWidget(to);
}

/** The widget for a Markdown image with a web address; local ones parse as embeds. */
export function webImageWidget(
  src: string,
  alt: string,
  width: number | null,
  height: number | null,
): WidgetType {
  return /^https?:/i.test(src)
    ? new WebImageWidget(src, alt, width, height)
    : new NoteTextWidget(alt || src, 'cm-vMissing');
}
