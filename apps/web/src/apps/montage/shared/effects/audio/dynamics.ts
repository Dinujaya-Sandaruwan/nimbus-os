/**
 * Dynamics, as in Premiere's Dynamics effect: a gate that closes on quiet
 * passages, a compressor with makeup gain, then a limiter. The gate is
 * built from native nodes: the sound's level is rectified and smoothed,
 * then shaped into a gain of 0 below the threshold and 1 above it.
 * Browsers' compressors add a makeup gain of their own, which is taken
 * back out so Makeup Gain and Limit mean what they say, and a stage
 * that's switched off is passed around, since each adds 6 ms of lookahead.
 */
import { dbToGain } from '../../playback/gain';
import { bool, num, type EffectDef, type ParamDef } from '../types';
import { db, jump, ramp, stereo } from './nodes';

const CURVE = 2048;
/** dB over which the gate eases from shut to open. */
const KNEE = 6;

const ms = (key: string, name: string, fallback: number, max: number): ParamDef => ({
  key,
  name,
  kind: 'number',
  default: fallback,
  min: 0,
  max,
  hardMin: 0,
  hardMax: max,
  step: 1,
  unit: 'ms',
});

const toggle = (key: string, name: string, fallback: boolean): ParamDef => ({
  key,
  name,
  kind: 'boolean',
  default: fallback,
});

/** |x|, so the smoothed signal follows the sound's level. */
function rectifier(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(CURVE);
  for (let i = 0; i < CURVE; i++) curve[i] = Math.abs((i / (CURVE - 1)) * 2 - 1);
  return curve;
}

/** The gate's gain for each level: shut below `threshold` dB, open above it. */
export function gateCurve(threshold: number, open: boolean): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(CURVE);
  for (let i = 0; i < CURVE; i++) {
    const level = Math.abs((i / (CURVE - 1)) * 2 - 1);
    const above = 20 * Math.log10(Math.max(level, 1e-6)) - threshold;
    curve[i] = open ? 1 : Math.max(0, Math.min(1, (above + KNEE) / KNEE));
  }
  return curve;
}

/**
 * The dB a Web Audio compressor adds by itself with a hard knee: the spec
 * makes up 0.6 of what the curve takes off a full-scale signal.
 */
export function autoMakeup(threshold: number, ratio: number): number {
  return -0.6 * threshold * (1 - 1 / Math.max(1, ratio));
}

/** A stage that's either in the path or passed around. */
function bypassable(context: BaseAudioContext, from: AudioNode, stage: AudioNode, to: AudioNode) {
  const on = context.createGain();
  const off = context.createGain();
  from.connect(stage);
  stage.connect(on);
  on.connect(to);
  from.connect(off);
  off.connect(to);
  return (active: boolean, when: number) => {
    jump(on.gain, active ? 1 : 0, when);
    jump(off.gain, active ? 0 : 1, when);
  };
}

export const DYNAMICS: EffectDef = {
  type: 'dynamics',
  name: 'Dynamics',
  category: 'audio',
  group: 'Amplitude and Compression',
  params: [
    toggle('gate', 'Gate', false),
    db('gateThreshold', 'Gate Threshold', -50, -96, 0),
    ms('gateRelease', 'Gate Release', 100, 1000),
    toggle('compressor', 'Compressor', true),
    db('threshold', 'Threshold', -20, -60, 0),
    {
      key: 'ratio',
      name: 'Ratio',
      kind: 'number',
      default: 4,
      min: 1,
      max: 20,
      hardMin: 1,
      hardMax: 20,
      step: 0.1,
    },
    ms('attack', 'Attack', 10, 1000),
    ms('release', 'Release', 100, 1000),
    db('makeup', 'Makeup Gain', 0, 0, 30),
    toggle('limiter', 'Limiter', false),
    db('limit', 'Limit', -1, -30, 0),
  ],
  audio: (context) => {
    const input = stereo(context);
    const vca = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const makeup = context.createGain();
    const limiter = context.createDynamicsCompressor();
    const output = context.createGain();
    input.connect(vca);
    const compress = bypassable(context, vca, compressor, makeup);
    const limit = bypassable(context, makeup, limiter, output);
    // Level detection for the gate drives the VCA's gain.
    vca.gain.value = 0;
    const rectify = context.createWaveShaper();
    rectify.curve = rectifier();
    const smooth = context.createBiquadFilter();
    smooth.type = 'lowpass';
    const shape = context.createWaveShaper();
    input.connect(rectify);
    rectify.connect(smooth);
    smooth.connect(shape);
    shape.connect(vca.gain);
    compressor.knee.value = 0;
    limiter.knee.value = 0;
    limiter.attack.value = 0.001;
    limiter.ratio.value = 20;
    let gate = '';
    return {
      input,
      output,
      set(values, when) {
        const gating = bool(values, 'gate');
        const opensAt = num(values, 'gateThreshold', -50);
        const key = `${String(gating)}:${String(opensAt)}`;
        if (key !== gate) {
          shape.curve = gateCurve(opensAt, !gating);
          gate = key;
        }
        const release = Math.max(1, num(values, 'gateRelease', 100)) / 1000;
        ramp(smooth.frequency, 1 / (2 * Math.PI * release), when);

        const compressing = bool(values, 'compressor');
        const threshold = num(values, 'threshold', -20);
        const ratio = num(values, 'ratio', 4);
        compress(compressing, when);
        jump(compressor.threshold, threshold, when);
        jump(compressor.ratio, ratio, when);
        jump(compressor.attack, num(values, 'attack', 10) / 1000, when);
        jump(compressor.release, Math.max(10, num(values, 'release', 100)) / 1000, when);
        const added = autoMakeup(threshold, ratio);
        ramp(makeup.gain, compressing ? dbToGain(num(values, 'makeup') - added) : 1, when);

        const limiting = bool(values, 'limiter');
        const ceiling = num(values, 'limit', -1);
        limit(limiting, when);
        jump(limiter.threshold, ceiling, when);
        ramp(output.gain, limiting ? dbToGain(-autoMakeup(ceiling, 20)) : 1, when);
      },
    };
  },
};

export const DYNAMICS_EFFECTS: readonly EffectDef[] = [DYNAMICS];
