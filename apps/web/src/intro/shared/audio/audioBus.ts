const STORAGE_KEY = 'nimbus-intro:muted';

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = readMuted();
const listeners = new Set<(muted: boolean) => void>();

/**
 * One AudioContext for the page, created lazily inside a user gesture (the
 * browser refuses to start audio before one). Returns null when Web Audio is
 * missing so callers can simply skip their sound.
 */
export function getAudio(): { context: AudioContext; output: GainNode } | null {
  if (!context) {
    try {
      context = new AudioContext();
    } catch {
      return null;
    }
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') void context.resume();
  return master ? { context, output: master } : null;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
  if (context && master) master.gain.setTargetAtTime(value ? 0 : 0.8, context.currentTime, 0.05);
  for (const listener of listeners) listener(value);
}

export function onMutedChange(listener: (muted: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
