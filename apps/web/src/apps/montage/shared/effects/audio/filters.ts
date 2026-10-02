/**
 * Filter and EQ effects on Web Audio biquads: Bass, Treble, Highpass,
 * Lowpass, Bandpass, Notch and a five-band Parametric Equalizer.
 */
import { dbToGain } from '../../playback/gain';
import { num, type AudioFx, type EffectDef, type ParamDef, type Values } from '../types';
import { db, hz, ramp, stereo } from './nodes';

const GROUP = 'Filter and EQ';

const q = (key: string, name: string, fallback: number): ParamDef => ({
  key,
  name,
  kind: 'number',
  default: fallback,
  min: 0.1,
  max: 18,
  hardMin: 0.0001,
  hardMax: 100,
  step: 0.01,
});

/** One biquad; `apply` sets it from the effect's values. */
function single(
  context: BaseAudioContext,
  type: BiquadFilterType,
  apply: (filter: BiquadFilterNode, values: Values, when: number) => void,
): AudioFx {
  const input = stereo(context);
  const filter = context.createBiquadFilter();
  filter.type = type;
  input.connect(filter);
  return {
    input,
    output: filter,
    set(values, when) {
      apply(filter, values, when);
    },
  };
}

function shelf(type: 'lowshelf' | 'highshelf', frequency: number): EffectDef['audio'] {
  return (context) =>
    single(context, type, (filter, values, when) => {
      filter.frequency.value = frequency;
      ramp(filter.gain, num(values, 'boost'), when);
    });
}

function pass(type: BiquadFilterType, withQ: boolean): EffectDef['audio'] {
  return (context) =>
    single(context, type, (filter, values, when) => {
      ramp(filter.frequency, num(values, 'cutoff', 1000), when);
      if (withQ) ramp(filter.Q, num(values, 'q', 1), when);
    });
}

export const BASS: EffectDef = {
  type: 'bass',
  name: 'Bass',
  category: 'audio',
  group: GROUP,
  params: [db('boost', 'Boost', 0, -24, 24)],
  audio: shelf('lowshelf', 200),
};

export const TREBLE: EffectDef = {
  type: 'treble',
  name: 'Treble',
  category: 'audio',
  group: GROUP,
  params: [db('boost', 'Boost', 0, -24, 24)],
  audio: shelf('highshelf', 4000),
};

export const HIGHPASS: EffectDef = {
  type: 'highpass',
  name: 'Highpass',
  category: 'audio',
  group: GROUP,
  params: [hz('cutoff', 'Cutoff', 200)],
  audio: pass('highpass', false),
};

export const LOWPASS: EffectDef = {
  type: 'lowpass',
  name: 'Lowpass',
  category: 'audio',
  group: GROUP,
  params: [hz('cutoff', 'Cutoff', 2000)],
  audio: pass('lowpass', false),
};

export const BANDPASS: EffectDef = {
  type: 'bandpass',
  name: 'Bandpass',
  category: 'audio',
  group: GROUP,
  params: [hz('cutoff', 'Center', 1000), q('q', 'Q', 1)],
  audio: pass('bandpass', true),
};

export const NOTCH: EffectDef = {
  type: 'notch',
  name: 'Notch Filter',
  category: 'audio',
  group: GROUP,
  params: [hz('cutoff', 'Frequency', 60), q('q', 'Q', 10)],
  audio: pass('notch', true),
};

/** The Parametric Equalizer's bands: a low shelf, three peaks and a high shelf. */
const BANDS = [
  { key: 'low', name: 'Low', type: 'lowshelf', frequency: 100 },
  { key: 'mid1', name: 'Mid 1', type: 'peaking', frequency: 400 },
  { key: 'mid2', name: 'Mid 2', type: 'peaking', frequency: 1500 },
  { key: 'mid3', name: 'Mid 3', type: 'peaking', frequency: 5000 },
  { key: 'high', name: 'High', type: 'highshelf', frequency: 10000 },
] as const;

export const PARAMETRIC_EQ: EffectDef = {
  type: 'parametric-eq',
  name: 'Parametric Equalizer',
  category: 'audio',
  group: GROUP,
  params: [
    ...BANDS.flatMap((band) => [
      hz(`${band.key}Frequency`, `${band.name} Frequency`, band.frequency),
      db(`${band.key}Gain`, `${band.name} Gain`, 0, -30, 30),
      ...(band.type === 'peaking' ? [q(`${band.key}Q`, `${band.name} Q`, 1)] : []),
    ]),
    db('output', 'Output Gain', 0, -30, 30),
  ],
  audio: (context) => {
    const input = stereo(context);
    const output = context.createGain();
    const filters = BANDS.map((band) => {
      const filter = context.createBiquadFilter();
      filter.type = band.type;
      return filter;
    });
    let last: AudioNode = input;
    for (const filter of filters) {
      last.connect(filter);
      last = filter;
    }
    last.connect(output);
    return {
      input,
      output,
      set(values, when) {
        BANDS.forEach((band, index) => {
          const filter = filters[index];
          if (!filter) return;
          ramp(filter.frequency, num(values, `${band.key}Frequency`, band.frequency), when);
          ramp(filter.gain, num(values, `${band.key}Gain`), when);
          if (band.type === 'peaking') ramp(filter.Q, num(values, `${band.key}Q`, 1), when);
        });
        ramp(output.gain, dbToGain(num(values, 'output')), when);
      },
    };
  },
};

export const FILTER_EFFECTS: readonly EffectDef[] = [
  BASS,
  TREBLE,
  HIGHPASS,
  LOWPASS,
  BANDPASS,
  NOTCH,
  PARAMETRIC_EQ,
];
