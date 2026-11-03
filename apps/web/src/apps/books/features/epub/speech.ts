/**
 * Read aloud: the page's text broken into sentences and spoken one at a time
 * through speechSynthesis, so each can be marked on the page as it is read.
 */
export interface SpokenChunk {
  text: string;
  range: Range;
}

const MAX_CHUNK = 240;
const SENTENCE_END = /[.!?…]["'”’)]*\s|[\n\r]+/g;

/** The sentences from a text node onward, with a range for each. */
export function chunksFrom(leaves: Node[], from: number, offset: number, doc: Document): SpokenChunk[] {
  const chunks: SpokenChunk[] = [];
  for (let i = from; i < leaves.length; i++) {
    const node = leaves[i];
    if (node?.nodeType !== Node.TEXT_NODE) continue;
    const value = node.nodeValue ?? '';
    let start = i === from ? offset : 0;
    const push = (end: number) => {
      const text = value.slice(start, end).replace(/\s+/g, ' ').trim();
      if (text.length > 0) {
        const range = doc.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        chunks.push({ text, range });
      }
      start = end;
    };
    SENTENCE_END.lastIndex = start;
    for (let match = SENTENCE_END.exec(value); match; match = SENTENCE_END.exec(value)) {
      const end = match.index + match[0].length;
      while (end - start > MAX_CHUNK) push(start + MAX_CHUNK);
      push(end);
    }
    while (value.length - start > MAX_CHUNK) push(start + MAX_CHUNK);
    push(value.length);
  }
  return chunks;
}

export function speechAvailable(): boolean {
  return 'speechSynthesis' in window;
}

export interface SpeechOptions {
  rate: number;
  voice: string | null;
}

/** Speaks chunks one after another; a new `start` or a `stop` ends what is under way. */
export class Speaker {
  private run = 0;
  paused = false;

  constructor(
    private readonly onChunk: (chunk: SpokenChunk) => void,
    private readonly onEnd: () => void,
  ) {}

  start(chunks: SpokenChunk[], options: SpeechOptions): void {
    const run = ++this.run;
    speechSynthesis.cancel();
    this.paused = false;
    let index = 0;
    const speakNext = () => {
      if (run !== this.run) return;
      const chunk = chunks[index++];
      if (!chunk) {
        this.onEnd();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      utterance.rate = options.rate;
      const voice = speechSynthesis.getVoices().find((v) => v.voiceURI === options.voice);
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (run === this.run) this.onChunk(chunk);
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
