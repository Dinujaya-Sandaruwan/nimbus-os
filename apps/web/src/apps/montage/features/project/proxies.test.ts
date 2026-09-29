import { describe, expect, it } from 'vitest';

import { createMediaItem, createProject } from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import type { MediaInfo } from '../../shared/model/types';
import { attachProxy, detachProxies, hasProxies, proxyFiles } from './proxies';

const INFO: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 3840,
  height: 2160,
  rotation: 0,
  rate: { num: 30, den: 1 },
  videoCodec: 'hevc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 1000,
};

describe('proxies', () => {
  const clip = createMediaItem('/v/a.mp4', INFO);
  const subclip = { ...createMediaItem('/v/a.mp4', INFO), range: { start: 1, end: 2 } };
  const other = createMediaItem('/v/b.mp4', INFO);
  const song = createMediaItem('/v/song.mp3', { ...INFO, hasVideo: false });
  const photo = createMediaItem('/v/photo.jpg', { ...INFO, still: true });
  const project = addItems(createProject(), [clip, subclip, other, song, photo]);
  const all = [clip.id, subclip.id, other.id, song.id, photo.id];

  it('makes one proxy per video file, leaving out sound and stills', () => {
    expect(proxyFiles(project, all)).toEqual(['/v/a.mp4', '/v/b.mp4']);
    expect(proxyFiles(project, [song.id, photo.id])).toEqual([]);
  });

  it('attaches a proxy to every item playing the file', () => {
    const next = attachProxy(project, '/v/a.mp4', '/p/a_Proxy.mp4');
    expect(next.items[clip.id]).toMatchObject({ proxy: '/p/a_Proxy.mp4' });
    expect(next.items[subclip.id]).toMatchObject({ proxy: '/p/a_Proxy.mp4' });
    expect(next.items[other.id]).toBe(other);
    expect(hasProxies(next, [subclip.id])).toBe(true);
    expect(hasProxies(next, [other.id])).toBe(false);
  });

  it('detaches the proxies of the chosen items’ files', () => {
    const attached = attachProxy(
      attachProxy(project, '/v/a.mp4', '/p/a_Proxy.mp4'),
      '/v/b.mp4',
      '/p/b_Proxy.mp4',
    );
    const next = detachProxies(attached, [subclip.id]);
    expect(next.items[clip.id]).not.toHaveProperty('proxy');
    expect(next.items[subclip.id]).not.toHaveProperty('proxy');
    expect(next.items[other.id]).toMatchObject({ proxy: '/p/b_Proxy.mp4' });
    expect(detachProxies(project, all)).toBe(project);
  });
});
