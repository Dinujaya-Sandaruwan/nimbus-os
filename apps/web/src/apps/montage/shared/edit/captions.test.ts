import { describe, expect, it } from 'vitest';

import { createSequence } from '../model/create';
import type { Sequence } from '../model/types';
import {
  addCaption,
  addCaptionTrack,
  captionAt,
  captionsFromCues,
  cuesFromCaptions,
  importCaptions,
  moveCaptions,
  removeCaptions,
  removeCaptionTrack,
  retimeCaption,
  setCaptionStyle,
  setCaptionText,
  setCaptionTrack,
  showCaptionTrack,
  shownCaptionTrack,
} from './captions';

const RATE = { num: 30, den: 1 };

/** A sequence with one caption track holding captions at `[start, duration]`. */
function withCaptions(...spans: [number, number][]) {
  const added = addCaptionTrack(createSequence('Sequence 01'));
  let sequence: Sequence = added.sequence;
  const ids: string[] = [];
  for (const [start, duration] of spans) {
    const result = addCaption(sequence, added.trackId, start, duration, `at ${String(start)}`);
    if (!result) throw new Error('no room');
    sequence = result.sequence;
    ids.push(result.captionId);
  }
  return { sequence, trackId: added.trackId, ids };
}

const spans = (sequence: Sequence) =>
  sequence.captionTracks[0]?.captions.map((c) => [c.start, c.duration]);

describe('caption tracks', () => {
  it('adds numbered tracks on top, showing only the newest', () => {
    const one = addCaptionTrack(createSequence('Sequence 01'));
    const two = addCaptionTrack(one.sequence);
    expect(two.sequence.captionTracks.map((t) => [t.name, t.shown])).toEqual([
      ['Subtitle 2', true],
      ['Subtitle 1', false],
    ]);
    expect(shownCaptionTrack(two.sequence)?.id).toBe(two.trackId);
  });

  it('shows one track at a time, or none', () => {
    const one = addCaptionTrack(createSequence('Sequence 01'));
    const two = addCaptionTrack(one.sequence);
    const first = showCaptionTrack(two.sequence, one.trackId, true);
    expect(shownCaptionTrack(first)?.id).toBe(one.trackId);
    expect(first.captionTracks.filter((t) => t.shown)).toHaveLength(1);
    expect(shownCaptionTrack(showCaptionTrack(first, one.trackId, false))).toBeNull();
  });

  it('renames, locks, styles and removes a track', () => {
    const { sequence, trackId } = withCaptions();
    const named = setCaptionTrack(sequence, trackId, { name: 'English', locked: true });
    expect(named.captionTracks[0]).toMatchObject({ name: 'English', locked: true });
    const styled = setCaptionStyle(named, trackId, { size: 72, placement: 'top' });
    expect(styled.captionTracks[0]?.style).toMatchObject({ size: 72, placement: 'top' });
    expect(removeCaptionTrack(styled, trackId).captionTracks).toEqual([]);
  });
});

describe('captions', () => {
  it('adds a caption after the one under the playhead, cut short by the next', () => {
    const { sequence, trackId } = withCaptions([0, 60], [100, 60]);
    const added = addCaption(sequence, trackId, 30, 90, 'hello');
    expect(added && spans(added.sequence)).toEqual([
      [0, 60],
      [60, 40],
      [100, 60],
    ]);
  });

  it("won't add where there's no room, or to a locked track", () => {
    const { sequence, trackId } = withCaptions([0, 60], [60, 60]);
    expect(addCaption(sequence, trackId, 10, 30)).toBeNull();
    const locked = setCaptionTrack(sequence, trackId, { locked: true });
    expect(addCaption(locked, trackId, 200, 30)).toBeNull();
  });

  it('finds the caption showing at a frame', () => {
    const { sequence, ids } = withCaptions([0, 60], [100, 60]);
    const track = sequence.captionTracks[0];
    if (!track) throw new Error('no track');
    expect(captionAt(track, 59)?.id).toBe(ids[0]);
    expect(captionAt(track, 60)).toBeNull();
    expect(captionAt(track, 100)?.id).toBe(ids[1]);
  });

  it('edits text', () => {
    const { sequence, ids } = withCaptions([0, 60]);
    const edited = setCaptionText(sequence, ids[0] ?? '', 'Hi\nthere');
    expect(edited.captionTracks[0]?.captions[0]?.text).toBe('Hi\nthere');
  });

  it('retimes a caption between its neighbours', () => {
    const { sequence, ids } = withCaptions([0, 60], [100, 60], [200, 60]);
    const id = ids[1] ?? '';
    expect(spans(retimeCaption(sequence, id, 80, 190))?.[1]).toEqual([80, 110]);
    expect(spans(retimeCaption(sequence, id, 20, 300))?.[1]).toEqual([60, 140]);
    expect(retimeCaption(sequence, id, 150, 150)).toBe(sequence);
  });

  it('moves captions as far as the ones left behind allow', () => {
    const { sequence, ids } = withCaptions([0, 60], [100, 60], [200, 60]);
    const middle = new Set([ids[1] ?? '']);
    expect(spans(moveCaptions(sequence, middle, 20))?.[1]).toEqual([120, 60]);
    expect(spans(moveCaptions(sequence, middle, 90))?.[1]).toEqual([140, 60]);
    expect(spans(moveCaptions(sequence, middle, -90))?.[1]).toEqual([60, 60]);
    const both = new Set([ids[1] ?? '', ids[2] ?? '']);
    expect(spans(moveCaptions(sequence, both, 500))).toEqual([
      [0, 60],
      [600, 60],
      [700, 60],
    ]);
    const first = new Set([ids[0] ?? '']);
    expect(moveCaptions(sequence, first, -10)).toBe(sequence);
  });

  it('removes captions', () => {
    const { sequence, ids } = withCaptions([0, 60], [100, 60]);
    expect(spans(removeCaptions(sequence, new Set([ids[0] ?? ''])))).toEqual([[100, 60]]);
  });
});

describe('caption files', () => {
  it('turns cues into frames, trimming ones that overlap', () => {
    const captions = captionsFromCues(
      [
        { start: 1, end: 3, text: 'one' },
        { start: 2, end: 4, text: 'two' },
        { start: 2, end: 2.01, text: 'blink' },
      ],
      RATE,
    );
    expect(captions.map((c) => [c.start, c.duration, c.text])).toEqual([
      [30, 30, 'one'],
      [60, 60, 'two'],
    ]);
  });

  it('turns captions back into cues, leaving out empty ones', () => {
    const { sequence } = withCaptions([30, 60], [120, 15]);
    const track = sequence.captionTracks[0];
    if (!track) throw new Error('no track');
    const empty = { id: 'x', start: 300, duration: 30, text: ' ' };
    const blank = { ...track, captions: [...track.captions, empty] };
    expect(cuesFromCaptions(blank, RATE)).toEqual([
      { start: 1, end: 3, text: 'at 30' },
      { start: 4, end: 4.5, text: 'at 120' },
    ]);
  });

  it('imports cues as a new shown track', () => {
    const { sequence } = withCaptions([0, 30]);
    const imported = importCaptions(sequence, [{ start: 0, end: 1, text: 'Hi' }], 'talk.srt');
    const [track, old] = imported.sequence.captionTracks;
    expect(track).toMatchObject({ id: imported.trackId, name: 'talk.srt', shown: true });
    expect(track?.captions.map((c) => c.text)).toEqual(['Hi']);
    expect(old?.shown).toBe(false);
  });
});
