import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SubtitleLayer } from './SubtitleLayer';
import type { Cue } from './parse';

const VIEW = {
  clearance: 84,
  pictureHeight: (box: { height: number }) => box.height,
  beside: false,
  peeking: false,
  sample: false,
};
const video = { currentTime: 5, ownerDocument: document } as HTMLVideoElement;
const cue = (text: string): Cue => ({ start: 0, end: 10, text });

afterEach(cleanup);

describe('SubtitleLayer', () => {
  it('shows a second language with the first, each in its own language', () => {
    render(
      <SubtitleLayer
        video={video}
        cues={[cue('A made-up line')]}
        delay={0}
        language="en"
        second={{ cues: [cue('මේ')], language: 'si' }}
        view={VIEW}
      />,
    );
    expect(screen.getByText('A made-up line').closest('p')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('මේ').closest('p')).toHaveAttribute('lang', 'si');
  });

  it('keeps machine-translated Sinhala sentences apart on either line', () => {
    const joined = 'මේ.කි';
    const spaced = 'මේ. කි';
    render(
      <SubtitleLayer
        video={video}
        cues={[cue('A made-up line')]}
        delay={0}
        language="en"
        second={{ cues: [cue(joined)], language: 'si' }}
        view={VIEW}
      />,
    );
    expect(screen.getByText(spaced)).toBeInTheDocument();
    cleanup();
    render(
      <SubtitleLayer
        video={video}
        cues={[cue(joined)]}
        delay={0}
        language="si"
        second={null}
        view={VIEW}
      />,
    );
    expect(screen.getByText(spaced)).toBeInTheDocument();
  });

  it('shows the second alone while only it has something to say', () => {
    const later: Cue = { start: 50, end: 60, text: 'Not yet' };
    render(
      <SubtitleLayer
        video={video}
        cues={[later]}
        delay={0}
        language="en"
        second={{ cues: [cue('A made-up line')], language: 'en' }}
        view={VIEW}
      />,
    );
    expect(screen.getByText('A made-up line')).toBeInTheDocument();
    expect(screen.queryByText('Not yet')).toBeNull();
  });
});
