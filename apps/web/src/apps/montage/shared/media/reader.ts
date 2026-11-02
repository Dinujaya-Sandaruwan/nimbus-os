/**
 * Reading one clip's frames in order, with a cache. Frames just shown stay
 * decoded, so stepping back or scrubbing over them again costs nothing, and
 * once playback walks forward the reader decodes a few frames past the
 * playhead between requests, so the next one is ready when it's asked for.
 * A jump elsewhere seeks straight there.
 */

/** A decoded frame and the moment it covers, in seconds. */
export interface TimedFrame {
  timestamp: number;
  duration: number;
}

/** Where a reader gets its frames: decoded one after another, or by seeking. */
export interface FrameSource<F extends TimedFrame> {
  /** Frames in order, from the one showing at `start`. */
  frames(start: number): AsyncGenerator<F, void>;
  /** The frame showing at `time`, found by seeking. */
  frameAt(time: number): Promise<F | null>;
}

/** Jumps forward shorter than this decode through the frames in between rather than seek. */
const MAX_WALK = 1.5;
/** Slack for timestamps, which are floats: a frame ends where the next starts. */
const EPSILON = 1e-6;

const ends = (frame: TimedFrame) => frame.timestamp + frame.duration;

export class FrameReader<F extends TimedFrame> {
  /** Decoded frames, in time order; not necessarily one after another. */
  private kept: F[] = [];
  private stream: AsyncGenerator<F, void> | null = null;
  /** The last frame read in order, where reading on continues. */
  private head: F | null = null;
  private ended = false;
  /** The time last asked for, which frames are kept near. */
  private now = 0;
  /** Requests queued behind the one running; reading ahead waits for them. */
  private waiting = 0;
  private queue: Promise<unknown> = Promise.resolve();

  /**
   * @param first The file's first timestamp; earlier times show its first frame.
   * @param capacity Frames kept decoded at most.
   * @param ahead Frames past the playhead to decode while playing.
   */
  constructor(
    private readonly source: FrameSource<F>,
    private readonly first: number,
    private readonly capacity: number,
    private readonly ahead: number,
  ) {}

  /** The frame showing at `time` seconds; requests are answered in order. */
  frameAt(time: number): Promise<F | null> {
    this.waiting++;
    const run = this.queue.then(() => {
      this.waiting--;
      return this.read(Math.max(time, this.first));
    });
    this.queue = run.then(() => this.readAhead()).catch(() => undefined);
    return run;
  }

  private async read(time: number): Promise<F | null> {
    this.now = time;
    const kept = this.find(time);
    if (kept) return kept;
    const head = this.head;
    if (head && time > head.timestamp && time - head.timestamp < MAX_WALK) {
      for (;;) {
        const next = await this.pull();
        // The end of the file: keep showing its last frame.
        if (!next || ends(next) > time + EPSILON) return this.latest(time);
      }
    }
    this.close();
    const frame = await this.source.frameAt(time);
    if (frame) {
      this.keep(frame);
      this.head = frame;
    }
    return frame;
  }

  /** Decodes past the playhead while no request is waiting, once playback is walking forward. */
  private async readAhead() {
    while (this.waiting === 0 && this.stream && !this.ended) {
      const ahead = this.kept.filter((f) => f.timestamp > this.now).length;
      if (ahead >= this.ahead || !(await this.pull())) break;
    }
  }

  /** The next frame in order after the head, kept; null at the end of the file. */
  private async pull(): Promise<F | null> {
    const head = this.head;
    if (!head || this.ended) return null;
    this.stream ??= this.source.frames(head.timestamp + head.duration / 2);
    for (;;) {
      const next = await this.stream.next();
      if (next.done) {
        this.ended = true;
        return null;
      }
      // The stream starts at the head itself.
      if (next.value.timestamp <= head.timestamp) continue;
      this.head = next.value;
      this.keep(next.value);
      return next.value;
    }
  }

  private find(time: number): F | null {
    return this.kept.find((f) => time >= f.timestamp - EPSILON && time < ends(f) - EPSILON) ?? null;
  }

  /** The last kept frame starting by `time`, for times in a gap or past the end. */
  private latest(time: number): F | null {
    return this.kept.findLast((f) => f.timestamp <= time + EPSILON) ?? null;
  }

  /** Adds a frame, dropping those farthest from the playhead past capacity. */
  private keep(frame: F) {
    const at = this.kept.findIndex((f) => f.timestamp >= frame.timestamp);
    if (at < 0) this.kept.push(frame);
    else if (this.kept[at]?.timestamp === frame.timestamp) this.kept[at] = frame;
    else this.kept.splice(at, 0, frame);
    while (this.kept.length > this.capacity) {
      const distance = (f: F) => Math.abs(f.timestamp - this.now);
      let far = 0;
      this.kept.forEach((f, i) => {
        const farthest = this.kept[far];
        if (farthest && distance(f) > distance(farthest)) far = i;
      });
      this.kept.splice(far, 1);
    }
  }

  /** Stops reading in order; the kept frames stay for later requests. */
  close() {
    void this.stream?.return();
    this.stream = null;
    this.head = null;
    this.ended = false;
  }

  /** Lets every decoded frame go. */
  dispose() {
    this.close();
    this.kept = [];
  }
}
