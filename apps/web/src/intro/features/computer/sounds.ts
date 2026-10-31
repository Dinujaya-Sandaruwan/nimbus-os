import { getAudio } from '@/intro/shared/audio/audioBus';

let noise: AudioBuffer | null = null;

/** Two seconds of brown-ish noise, looped for the fans. */
function noiseBuffer(context: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.035 * (Math.random() * 2 - 1)) / 1.035;
    data[i] = last * 3.2;
  }
  return noise;
}

/** Tactile switch: a bright tick over a small thump. */
export function playClick(): void {
  const audio = getAudio();
  if (!audio) return;
  const { context, output } = audio;
  const now = context.currentTime;

  const tick = context.createBufferSource();
  tick.buffer = noiseBuffer(context);
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 3800;
  band.Q.value = 1.4;
  const tickGain = context.createGain();
  tickGain.gain.setValueAtTime(0.9, now);
  tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  tick.connect(band).connect(tickGain).connect(output);
  tick.start(now, Math.random());
  tick.stop(now + 0.05);

  const thump = context.createOscillator();
  thump.frequency.setValueAtTime(140, now);
  thump.frequency.exponentialRampToValueAtTime(60, now + 0.07);
  const thumpGain = context.createGain();
  thumpGain.gain.setValueAtTime(0.35, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  thump.connect(thumpGain).connect(output);
  thump.start(now);
  thump.stop(now + 0.1);
}

/** Fans spinning up to a steady whoosh. Returns a function that fades them out. */
export function startFanNoise(spinUp: number): () => void {
  const audio = getAudio();
  if (!audio) return () => undefined;
  const { context, output } = audio;
  const now = context.currentTime;

  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(120, now);
  filter.frequency.exponentialRampToValueAtTime(900, now + spinUp);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + spinUp * 0.6);
  gain.gain.setTargetAtTime(0.13, now + spinUp, 0.4);
  source.connect(filter).connect(gain).connect(output);
  source.start(now);

  return () => {
    const at = context.currentTime;
    gain.gain.cancelScheduledValues(at);
    gain.gain.setTargetAtTime(0.0001, at, 0.25);
    source.stop(at + 1.5);
  };
}

/** The single short beep of a clean POST. */
export function playPostBeep(): void {
  const audio = getAudio();
  if (!audio) return;
  const { context, output } = audio;
  const now = context.currentTime;
  const beep = context.createOscillator();
  beep.type = 'square';
  beep.frequency.value = 1000;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.05, now + 0.005);
  gain.gain.setValueAtTime(0.05, now + 0.14);
  gain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
  beep.connect(gain).connect(output);
  beep.start(now);
  beep.stop(now + 0.2);
}
