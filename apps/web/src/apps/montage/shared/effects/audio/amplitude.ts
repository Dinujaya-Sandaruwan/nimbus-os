/**
 * Audio effects that change level or move sound between channels:
 * Amplify, Gain, Invert, Fill Left with Right, Fill Right with Left and
 * Swap Channels.
 */
import { dbToGain } from '../../playback/gain';
import { num, type AudioFx, type EffectDef } from '../types';
import { db, ramp, stereo } from './nodes';

/** Left and right in, each output channel fed from one input channel. */
function route(context: BaseAudioContext, left: 0 | 1, right: 0 | 1): AudioFx {
  const input = stereo(context);
  const split = context.createChannelSplitter(2);
  const output = context.createChannelMerger(2);
  input.connect(split);
  split.connect(output, left, 0);
  split.connect(output, right, 1);
  return { input, output, set: () => undefined };
}

export const AMPLIFY: EffectDef = {
  type: 'amplify',
  name: 'Amplify',
  category: 'audio',
  group: 'Amplitude and Compression',
  params: [db('left', 'Left', 0, -96, 24), db('right', 'Right', 0, -96, 24)],
  audio: (context) => {
    const input = stereo(context);
    const split = context.createChannelSplitter(2);
    const output = context.createChannelMerger(2);
    const sides = [context.createGain(), context.createGain()] as const;
    input.connect(split);
    sides.forEach((side, channel) => {
      split.connect(side, channel);
      side.connect(output, 0, channel);
    });
    return {
      input,
      output,
      set(values, when) {
        ramp(sides[0].gain, dbToGain(num(values, 'left')), when);
        ramp(sides[1].gain, dbToGain(num(values, 'right')), when);
      },
    };
  },
};

export const GAIN: EffectDef = {
  type: 'gain',
  name: 'Gain',
  category: 'audio',
  group: 'Amplitude and Compression',
  params: [db('gain', 'Gain', 0, -96, 24)],
  audio: (context) => {
    const node = stereo(context);
    return {
      input: node,
      output: node,
      set(values, when) {
        ramp(node.gain, dbToGain(num(values, 'gain')), when);
      },
    };
  },
};

export const INVERT: EffectDef = {
  type: 'invert-audio',
  name: 'Invert',
  category: 'audio',
  group: 'Special',
  params: [],
  audio: (context) => {
    const node = stereo(context, -1);
    return { input: node, output: node, set: () => undefined };
  },
};

export const FILL_LEFT: EffectDef = {
  type: 'fill-left',
  name: 'Fill Left with Right',
  category: 'audio',
  group: 'Stereo Imagery',
  params: [],
  audio: (context) => route(context, 1, 1),
};

export const FILL_RIGHT: EffectDef = {
  type: 'fill-right',
  name: 'Fill Right with Left',
  category: 'audio',
  group: 'Stereo Imagery',
  params: [],
  audio: (context) => route(context, 0, 0),
};

export const SWAP_CHANNELS: EffectDef = {
  type: 'swap-channels',
  name: 'Swap Channels',
  category: 'audio',
  group: 'Stereo Imagery',
  params: [],
  audio: (context) => route(context, 1, 0),
};

export const AMPLITUDE_EFFECTS: readonly EffectDef[] = [
  AMPLIFY,
  GAIN,
  INVERT,
  FILL_LEFT,
  FILL_RIGHT,
  SWAP_CHANNELS,
];
