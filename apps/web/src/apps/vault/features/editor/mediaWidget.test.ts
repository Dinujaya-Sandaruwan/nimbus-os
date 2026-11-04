import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { editorEnv, type EditorEnv } from './env';
import { MediaWidget, releaseMedia } from './mediaWidget';
import { AttachmentWidget, embedWidget } from './widgets';

function viewWith(env: Partial<EditorEnv>) {
  const state = EditorState.create({
    extensions: [editorEnv.of({ current: { root: '/v', ...env } as EditorEnv })],
  });
  return new EditorView({ state, parent: document.body });
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('embedWidget', () => {
  const env = { resolve: (target: string) => target, listed: true } as unknown as EditorEnv;
  const ref = (target: string, alias: string | null = null) =>
    ({ target, alias, heading: null, block: null }) as never;

  it('plays sound and video, and leaves other files as chips', () => {
    expect(embedWidget(env, ref('a.mp3'))).toMatchObject({ kind: 'audio', name: 'a.mp3' });
    expect(embedWidget(env, ref('a.mp4'))).toMatchObject({ kind: 'video' });
    expect(embedWidget(env, ref('a.pdf'))).toBeInstanceOf(AttachmentWidget);
  });

  it('takes a size or a name from the alias', () => {
    expect(embedWidget(env, ref('a.mp4', '320'))).toMatchObject({ width: 320, name: 'a.mp4' });
    expect(embedWidget(env, ref('a.mp3', 'Morning talk'))).toMatchObject({ name: 'Morning talk' });
  });
});

describe('MediaWidget', () => {
  const stream = { read: vi.fn(), streamUrl: () => Promise.resolve('/stream/a') };

  it('shows it’s loading, then the browser’s own player', async () => {
    const view = viewWith({ io: stream });
    const dom = new MediaWidget('a.mp3', 'audio', 'a.mp3', null).toDOM(view);
    expect(dom.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Loading a.mp3');
    await settle();
    const audio = dom.querySelector('audio');
    expect(audio?.controls).toBe(true);
    expect(audio?.getAttribute('src')).toBe('/stream/a');
    expect(dom.querySelector('[role="status"]')).toBeNull();
    expect(dom.textContent).toContain('a.mp3');
    view.destroy();
  });

  it('sizes a video as asked', async () => {
    const view = viewWith({ io: stream });
    const dom = new MediaWidget('a.mp4', 'video', 'a.mp4', 320).toDOM(view);
    await settle();
    expect(dom.querySelector('video')?.width).toBe(320);
    view.destroy();
  });

  it('keeps what a speed extension adds above a video inside the widget', async () => {
    const view = viewWith({ io: stream });
    const dom = new MediaWidget('a.mp4', 'video', 'a.mp4', null).toDOM(view);
    await settle();
    const video = dom.querySelector('video');
    // Where such an extension inserts its panel. Outside the widget, the editor would take it as
    // typing, draw the line again and make a new video, for ever.
    expect(video?.parentElement?.parentElement).toBe(dom);
    view.destroy();
  });

  it('falls back to a chip that opens the file when it can’t be read', async () => {
    const view = viewWith({ io: { read: () => Promise.reject(new Error('gone')) } });
    const dom = new MediaWidget('a.mp3', 'audio', 'a.mp3', null).toDOM(view);
    await settle();
    expect(dom.querySelector('audio')).toBeNull();
    expect(dom.querySelector<HTMLElement>('.cm-vAttachment')?.dataset.openRel).toBe('a.mp3');
    view.destroy();
  });

  it('falls back to the chip when the browser can’t play it either', async () => {
    const view = viewWith({ io: stream });
    const dom = new MediaWidget('a.mkv', 'video', 'a.mkv', null).toDOM(view);
    await settle();
    dom.querySelector('video')?.dispatchEvent(new Event('error'));
    expect(dom.querySelector('video')).toBeNull();
    expect(dom.querySelector('.cm-vAttachment')).not.toBeNull();
    view.destroy();
  });

  it('reads a file once however often it’s drawn', async () => {
    const streamUrl = vi.fn(() => Promise.resolve('/stream/a'));
    const view = viewWith({ io: { read: vi.fn(), streamUrl } });
    const widget = new MediaWidget('a.mp3', 'audio', 'a.mp3', null);
    widget.toDOM(view);
    widget.toDOM(view);
    await settle();
    expect(streamUrl).toHaveBeenCalledTimes(1);
    view.destroy();
  });

  it('lets what it read go when the editor closes, and reads afresh for another', async () => {
    const revoke = vi.fn();
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:one');
    const view = viewWith({ io: { read: () => Promise.resolve(new Uint8Array([1])) } });
    new MediaWidget('a.mp3', 'audio', 'a.mp3', null).toDOM(view);
    await settle();
    expect(revoke).not.toHaveBeenCalled();
    releaseMedia(view);
    await settle();
    expect(revoke).toHaveBeenCalledWith('blob:one');
    view.destroy();
  });

  it('leaves the player’s events to the player, and a chip’s to the editor', () => {
    const widget = new MediaWidget('a.mp3', 'audio', 'a.mp3', null);
    const audio = document.createElement('audio');
    const chip = document.createElement('span');
    chip.className = 'cm-vAttachment';
    const added = document.createElement('button');
    const at = (target: Element) => {
      const event = new Event('mousedown');
      Object.defineProperty(event, 'target', { value: target });
      return event;
    };
    expect(widget.ignoreEvent(at(audio))).toBe(true);
    expect(widget.ignoreEvent(at(added))).toBe(true);
    expect(widget.ignoreEvent(at(chip))).toBe(false);
  });
});
