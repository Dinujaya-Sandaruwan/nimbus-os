/** The browser's own voices: the fallback for when a natural voice can't run. */
import type { SpokenChunk } from '../speech';

export function speechAvailable(): boolean {
  return 'speechSynthesis' in window;
}

/** The qualities browsers put in the names of their better voices. */
const QUALITY = /\b(natural|neural|premium|enhanced|siri)\b/i;
/** Novelty voices that macOS lists alongside the real ones. */
const NOVELTY =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|kathy|organ|pipe|princess|ralph|superstar|trinoids|whisper|wobble|zarvox|fred)\b/i;

interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

function score(voice: VoiceLike, lang: string): number {
  const wanted = lang.toLowerCase();
  const own = voice.lang.toLowerCase().replace('_', '-');
  let points = 0;
  if (own === wanted) points += 8;
  else if (own.split('-')[0] === wanted.split('-')[0]) points += 6;
  if (QUALITY.test(voice.name)) points += 4;
  if (NOVELTY.test(voice.name)) points -= 5;
  // A voice on the machine doesn't stop halfway through a sentence when the network does.
  if (voice.localService) points += 1;
  return points;
}

/** The voices worth offering for a language, best first. */
export function rankedSystemVoices<Voice extends VoiceLike>(voices: Voice[], lang: string, limit = 8): Voice[] {
  const wanted = (lang || 'en').toLowerCase().split('-')[0];
  return voices
    .filter((voice) => voice.lang.toLowerCase().replace('_', '-').split('-')[0] === wanted && !NOVELTY.test(voice.name))
    .sort((a, b) => score(b, lang || 'en') - score(a, lang || 'en'))
    .slice(0, limit);
}

/** The voice most likely to sound good for a book's language. */
export function bestSystemVoice<Voice extends VoiceLike>(voices: Voice[], lang: string): Voice | null {
  let best: Voice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const points = score(voice, lang || 'en');
    if (points > bestScore) {
      best = voice;
      bestScore = points;
    }
  }
  return best;
}

export interface SpeechOptions {
  rate: number;
  voice: string | null;
  lang: string;
}

/** Speaks chunks one after another; a new `start` or a `stop` ends what is under way. */
export class Speaker {
  private run = 0;
  paused = false;

  constructor(
    private readonly onChunk: (chunk: SpokenChunk, index: number) => void,
    private readonly onEnd: () => void,
  ) {}

  start(chunks: SpokenChunk[], from: number, options: SpeechOptions): void {
    const run = ++this.run;
    speechSynthesis.cancel();
    this.paused = false;
    let index = from;
    const voices = speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.voiceURI === options.voice) ?? bestSystemVoice(voices, options.lang);
    const speakNext = () => {
      if (run !== this.run) return;
      const at = index++;
      const chunk = chunks[at];
      if (!chunk) {
        this.onEnd();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      utterance.rate = options.rate;
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (run === this.run) this.onChunk(chunk, at);
      };
      utterance.onend = speakNext;
      utterance.onerror = (event) => {
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        speakNext();
      };
      speechSynthesis.speak(utterance);
    };
    speakNext();
  }

  pause(): void {
    speechSynthesis.pause();
    this.paused = true;
  }

  resume(): void {
    speechSynthesis.resume();
    this.paused = false;
  }

  stop(): void {
    this.run++;
    this.paused = false;
    speechSynthesis.cancel();
  }
}
