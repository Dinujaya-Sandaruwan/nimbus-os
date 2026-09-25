/**
 * Sample songs for an empty library. No recordings ship with the system,
 * so these are composed from a seeded pattern generator and rendered with
 * an OfflineAudioContext into ordinary WAV files in ~/Music, where they
 * behave like any other song.
 */
import { encodeWav } from '@/lib/wav';
import { fs } from '@/system/fs';
import { join } from '@/system/fs/paths';

const RATE = 24_000;
export const SAMPLE_ALBUM = 'Nimbus Sessions';
const ARTIST = 'Nimbus Ensemble';

type Scale = readonly number[];
const MAJOR: Scale = [0, 2, 4, 5, 7, 9, 11];
const MINOR: Scale = [0, 2, 3, 5, 7, 8, 10];
const DORIAN: Scale = [0, 2, 3, 5, 7, 9, 10];

interface Song {
  title: string;
  bpm: number;
  /** MIDI note of the key's root, around the bass octave. */
  root: number;
  scale: Scale;
  /** Scale degrees (0-based) of each bar's chord, repeated. */
  progression: number[];
  bars: number;
  seed: number;
  drums: 'soft' | 'pulse' | 'broken';
  lead: boolean;
}

export const SONGS: Song[] = [
  {
    title: 'First Light',
    bpm: 84,
    root: 48,
    scale: MAJOR,
    progression: [0, 4, 5, 3],
    bars: 16,
    seed: 11,
    drums: 'soft',
    lead: false,
  },
  {
    title: 'Tidal',
    bpm: 100,
    root: 45,
    scale: DORIAN,
    progression: [0, 5, 2, 6],
    bars: 16,
    seed: 23,
    drums: 'pulse',
    lead: true,
  },
  {
    title: 'Night Shift',
    bpm: 92,
    root: 41,
    scale: MINOR,
    progression: [0, 3, 5, 4],
    bars: 16,
    seed: 37,
    drums: 'broken',
    lead: true,
  },
];

/** A small deterministic generator, so every render sounds the same. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function hz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

function degree(song: Song, step: number, octave = 0): number {
  const size = song.scale.length;
  const index = ((step % size) + size) % size;
  return song.root + (song.scale[index] ?? 0) + 12 * (Math.floor(step / size) + octave);
}

function chord(song: Song, step: number, octave = 0): number[] {
  return [0, 2, 4].map((i) => degree(song, step + i, octave));
}

/** Everything a song is rendered into. */
class Mix {
  readonly ctx: OfflineAudioContext;
  readonly dry: GainNode;
  readonly wet: GainNode;
  private readonly noise: AudioBuffer;

  constructor(ctx: OfflineAudioContext, seconds: number, rand: () => number) {
    this.ctx = ctx;
    const master = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 3;
    master.connect(compressor).connect(ctx.destination);
    // Fade in and out.
    master.gain.setValueAtTime(0, 0);
    master.gain.linearRampToValueAtTime(1, 1.2);
    master.gain.setValueAtTime(1, seconds - 3);
    master.gain.linearRampToValueAtTime(0, seconds);

    this.dry = ctx.createGain();
    this.dry.connect(master);

    // A simple reverb from decaying noise.
    const reverb = ctx.createConvolver();
    const length = Math.floor(RATE * 2.2);
    const impulse = ctx.createBuffer(1, length, RATE);
    const data = impulse.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (rand() * 2 - 1) * (1 - i / length) ** 3;
    reverb.buffer = impulse;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.35;
    this.wet.connect(reverb).connect(master);

    this.noise = ctx.createBuffer(1, RATE, RATE);
    const noise = this.noise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1;
  }

  private out(node: AudioNode, send = 0.5): void {
    node.connect(this.dry);
    if (send) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      node.connect(s).connect(this.wet);
    }
  }

  pad(notes: number[], at: number, length: number): void {
    const { ctx } = this;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.045, at + 0.8);
    gain.gain.setValueAtTime(0.045, at + length - 0.2);
    gain.gain.linearRampToValueAtTime(0, at + length + 0.9);
    filter.connect(gain);
    this.out(gain, 0.9);
    for (const note of notes) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = hz(note);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(at);
        osc.stop(at + length + 1);
      }
    }
  }

  bass(note: number, at: number, length: number): void {
    const { ctx } = this;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.32, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.14, at + 0.25);
    gain.gain.setValueAtTime(0.14, at + length - 0.05);
    gain.gain.linearRampToValueAtTime(0, at + length);
    this.out(gain, 0);
    for (const [type, octave] of [
      ['triangle', 0],
      ['sine', -12],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = hz(note + octave);
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + length);
    }
  }

  pluck(note: number, at: number, level: number, bright = 2800): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = hz(note);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(bright, at);
    filter.frequency.exponentialRampToValueAtTime(400, at + 0.3);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + 0.45);
    osc.connect(filter).connect(gain);
    this.out(gain, 0.6);
    osc.start(at);
    osc.stop(at + 0.5);
  }

  kick(at: number, level = 0.8): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    osc.connect(gain);
    this.out(gain, 0);
    osc.start(at);
    osc.stop(at + 0.42);
  }

  private burst(
    at: number,
    length: number,
    level: number,
    filterType: BiquadFilterType,
    frequency: number,
    send: number,
  ): void {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
    source.connect(filter).connect(gain);
    this.out(gain, send);
    source.start(at, (at * 0.37) % 0.5);
    source.stop(at + length + 0.02);
  }

  hat(at: number, level = 0.06, open = false): void {
    this.burst(at, open ? 0.22 : 0.05, level, 'highpass', 7000, 0.1);
  }

  snare(at: number, level = 0.22): void {
    this.burst(at, 0.2, level, 'bandpass', 1900, 0.4);
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 190;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level * 0.8, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
    osc.connect(gain);
    this.out(gain, 0.2);
    osc.start(at);
    osc.stop(at + 0.12);
  }
}

const DRUMS = {
  // Per 16th-note step: k kick, s snare, h hat, o open hat.
  soft: ['k', '', 'h', '', '', '', 'h', '', 'k', '', 'h', '', 's', '', 'h', ''],
  pulse: ['k', 'h', 'h', 'h', 'ks', 'h', 'o', 'h', 'k', 'h', 'h', 'h', 'ks', 'h', 'o', 'h'],
  broken: ['k', '', 'h', '', 's', '', 'kh', '', '', 'h', 'k', 'h', 's', '', 'h', 'o'],
} as const;

export function songLength(song: Song): number {
  return (song.bars * 4 * 60) / song.bpm + 3;
}

function compose(song: Song, mix: Mix, rand: () => number): void {
  const beat = 60 / song.bpm;
  const bar = beat * 4;
  const step = beat / 4;
  let melody = 4;
  for (let b = 0; b < song.bars; b++) {
    const t = b * bar;
    const root = song.progression[b % song.progression.length] ?? 0;
    const intro = b < 4;
    const outro = b >= song.bars - 2;

    mix.pad(chord(song, root, 1), t, bar);
    if (!intro) {
      // Bass on the root, pushing into the next bar every other bar.
      mix.bass(degree(song, root), t, beat * 2.5);
      mix.bass(degree(song, root + (b % 2 ? 4 : 0)), t + beat * 2.5, beat * 1.5);
    }

    // Arpeggio over the chord, two octaves up and down.
    if (b >= 2) {
      const tones = [...chord(song, root, 2), degree(song, root, 3)];
      const pattern = [0, 1, 2, 3, 2, 1, 0, 1];
      for (let i = 0; i < 16; i++) {
        if (song.drums === 'soft' && i % 2) continue;
        const note = tones[pattern[i % pattern.length] ?? 0] ?? 60;
        const accent = i % 4 === 0 ? 1 : 0.6;
        mix.pluck(note, t + i * step, (intro ? 0.03 : 0.05) * accent, 1800 + 1400 * rand());
      }
    }

    if (!intro && !outro) {
      const pattern = DRUMS[song.drums];
      for (let i = 0; i < 16; i++) {
        const hits: string = pattern[i] ?? '';
        const at = t + i * step + (song.drums === 'broken' && i % 2 ? step * 0.12 : 0);
        if (hits.includes('k')) mix.kick(at);
        if (hits.includes('s')) mix.snare(at);
        if (hits.includes('h')) mix.hat(at, 0.03 + 0.03 * rand());
        if (hits.includes('o')) mix.hat(at, 0.05, true);
      }
    }

    // A wandering lead in the second half, staying near the chord.
    if (song.lead && b >= song.bars / 2 && !outro) {
      for (let i = 0; i < 8; i++) {
        if (rand() < 0.3) continue;
        melody += Math.round((rand() - 0.5) * 4);
        melody = Math.max(root, Math.min(root + 9, melody));
        mix.pluck(degree(song, melody, 3), t + i * beat * 0.5, 0.07, 3600);
      }
    }
  }
}

export async function renderSong(song: Song): Promise<Float32Array> {
  const seconds = songLength(song);
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
  const rand = random(song.seed);
  compose(song, new Mix(ctx, seconds, rand), rand);
  const rendered = await ctx.startRendering();
  const samples = rendered.getChannelData(0);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0)
    for (let i = 0; i < samples.length; i++) samples[i] = ((samples[i] ?? 0) / peak) * 0.9;
  return samples;
}

/**
 * Renders the sample songs into ~/Music/Nimbus Sessions, calling
 * `onProgress` after each one. Returns the new files' paths.
 */
export async function createSampleSongs(
  musicFolder: string,
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const folder = join(musicFolder, SAMPLE_ALBUM);
  await fs.mkdir(musicFolder).catch(() => undefined);
  await fs.mkdir(folder).catch(() => undefined);
  const paths: string[] = [];
  for (const [index, song] of SONGS.entries()) {
    const samples = await renderSong(song);
    const wav = encodeWav([samples], RATE, {
      title: song.title,
      artist: ARTIST,
      album: SAMPLE_ALBUM,
      track: index + 1,
      year: 2026,
      genre: 'Electronic',
    });
    const path = join(folder, `${String(index + 1).padStart(2, '0')} ${song.title}.wav`);
    await fs.write(path, wav);
    paths.push(path);
    onProgress?.(index + 1, SONGS.length);
  }
  return paths;
}
