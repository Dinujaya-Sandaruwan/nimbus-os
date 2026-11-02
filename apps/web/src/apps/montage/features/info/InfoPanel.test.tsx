import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { createMediaItem, createProject, createSequence } from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import type { MediaInfo } from '../../shared/model/types';
import { createMontageStore, MontageContext } from '../../shared/store/store';
import { InfoPanel } from './InfoPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INFO: MediaInfo = {
  duration: 6,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 640,
  height: 360,
  rotation: 0,
  rate: { num: 30, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 2048,
};

describe('InfoPanel', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows a selection without re-rendering for ever', () => {
    const media = createMediaItem('/home/user/Videos/a.mp4', INFO);
    const project = addItems(createProject(), [media, createSequence('Cut')]);
    const store = createMontageStore(project, null, 'Untitled');
    const host = document.body.appendChild(document.createElement('div'));
    act(() => {
      createRoot(host).render(
        <MontageContext.Provider value={store}>
          <InfoPanel />
        </MontageContext.Provider>,
      );
    });
    expect(host.textContent).toContain('Select a clip');
    act(() => {
      store.setState({ selectedItems: [media.id] });
    });
    expect(host.textContent).toContain('a.mp4');
    expect(host.textContent).toContain('640');
  });
});
