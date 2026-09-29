/**
 * The effects every clip has and can't remove: Motion, Opacity and Time
 * Remapping on video, Volume, Channel Volume and Panner on audio. The renderer and the audio
 * graph apply these themselves.
 */
import { BLEND_MODES } from '../render/blend';
import type { EffectDef } from './types';

export const MOTION: EffectDef = {
  type: 'motion',
  name: 'Motion',
  category: 'video',
  group: 'Intrinsic',
  intrinsic: true,
  params: [
    {
      key: 'position',
      name: 'Position',
      kind: 'point',
      default: (c) => [c.sequenceWidth / 2, c.sequenceHeight / 2],
    },
    {
      key: 'scale',
      name: 'Scale',
      kind: 'number',
      default: 100,
      min: 0,
      max: 400,
      hardMin: 0,
      hardMax: 10000,
      step: 0.1,
    },
    {
      key: 'scaleWidth',
      name: 'Scale Width',
      kind: 'number',
      default: 100,
      min: 0,
      max: 400,
      hardMin: 0,
      hardMax: 10000,
      step: 0.1,
    },
    { key: 'uniformScale', name: 'Uniform Scale', kind: 'boolean', default: true },
    { key: 'rotation', name: 'Rotation', kind: 'angle', default: 0, step: 0.1 },
    {
      key: 'anchor',
      name: 'Anchor Point',
      kind: 'point',
      default: (c) => [c.width / 2, c.height / 2],
    },
    {
      key: 'antiFlicker',
      name: 'Anti-flicker Filter',
      kind: 'number',
      default: 0,
      min: 0,
      max: 1,
      hardMin: 0,
      hardMax: 1,
      step: 0.01,
    },
  ],
};

export const OPACITY: EffectDef = {
  type: 'opacity',
  name: 'Opacity',
  category: 'video',
  group: 'Intrinsic',
  intrinsic: true,
  params: [
    {
      key: 'opacity',
      name: 'Opacity',
      kind: 'number',
      default: 100,
      min: 0,
      max: 100,
      hardMin: 0,
      hardMax: 100,
      step: 0.1,
      unit: '%',
    },
    {
      key: 'blendMode',
      name: 'Blend Mode',
      kind: 'choice',
      default: 'normal',
      options: BLEND_MODES.map((m) => ({ value: m.id, label: m.label })),
    },
  ],
};

/**
 * Time Remapping: how fast the picture plays, which keyframes ramp up and
 * down within the clip. It changes the frames shown, not the clip's length.
 */
export const TIME_REMAP: EffectDef = {
  type: 'time-remap',
  name: 'Time Remapping',
  category: 'video',
  group: 'Intrinsic',
  intrinsic: true,
  params: [
    {
      key: 'speed',
      name: 'Speed',
      kind: 'number',
      default: 100,
      min: 0,
      max: 1000,
      hardMin: 0,
      hardMax: 10000,
      step: 0.1,
      unit: '%',
    },
  ],
};

export const VOLUME: EffectDef = {
  type: 'volume',
  name: 'Volume',
  category: 'audio',
  group: 'Intrinsic',
  intrinsic: true,
  params: [
    { key: 'bypass', name: 'Bypass', kind: 'boolean', default: false },
    {
      key: 'level',
      name: 'Level',
      kind: 'number',
      default: 0,
      min: -60,
      max: 15,
      hardMax: 15,
      step: 0.1,
      unit: 'dB',
    },
  ],
};

export const CHANNEL_VOLUME: EffectDef = {
  type: 'channel-volume',
  name: 'Channel Volume',
  category: 'audio',
  group: 'Intrinsic',
  intrinsic: true,
  params: [
    {
      key: 'left',
      name: 'Left',
      kind: 'number',
      default: 0,
      min: -60,
      max: 15,
      hardMax: 15,
      step: 0.1,
      unit: 'dB',
    },
    {
      key: 'right',
      name: 'Right',
      kind: 'number',
      default: 0,
      min: -60,
      max: 15,
      hardMax: 15,
      step: 0.1,
      unit: 'dB',
    },
  ],
};

export const PANNER: EffectDef = {
  type: 'panner',
  name: 'Panner',
  category: 'audio',
  group: 'Intrinsic',
  intrinsic: true,
  params: [
    {
      key: 'balance',
      name: 'Balance',
      kind: 'number',
      default: 0,
      min: -100,
      max: 100,
      hardMin: -100,
      hardMax: 100,
      step: 1,
    },
  ],
};

export const INTRINSIC_EFFECTS: readonly EffectDef[] = [
  MOTION,
  OPACITY,
  TIME_REMAP,
  VOLUME,
  CHANNEL_VOLUME,
  PANNER,
];
