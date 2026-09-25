/**
 * One Wisp client (one WebSocket): opens a TCP connection per stream and
 * shuttles data both ways with Wisp's flow control.
 */
import type { Socket } from 'node:net';

import { ConnectError } from '../net/connect.js';

import { CloseReason, decodePacket, encodePacket, StreamType, WispError } from './protocol.js';

export interface SessionOptions {
  /** Opens a paused socket to a destination (see connectTcp). */
  connect: (host: string, port: number) => Promise<Socket>;
  /** Packets a client may send per stream before waiting for CONTINUE. */
  bufferSize?: number;
  maxStreams?: number;
  /** Bytes queued on the WebSocket, to pause sockets when the client is slow. */
  bufferedAmount?: () => number;
  log?: (message: string) => void;
}

interface Stream {
  socket: Socket | null;
  pending: Uint8Array[];
  /** DATA packets received since the last CONTINUE. */
  received: number;
  closed: boolean;
}

const HIGH_WATER = 4 * 1024 * 1024;
const LOW_WATER = 1024 * 1024;

const CLOSE_REASONS: Record<ConnectError['kind'], number> = {
  blocked: CloseReason.Blocked,
  unreachable: CloseReason.UnreachableHost,
  refused: CloseReason.Refused,
  timeout: CloseReason.Timeout,
};

export class WispSession {
  private readonly streams = new Map<number, Stream>();
  private readonly bufferSize: number;
  private readonly maxStreams: number;
  private drainTimer: ReturnType<typeof setInterval> | null = null;
  private ended = false;

  constructor(
    private readonly send: (bytes: Uint8Array) => void,
    private readonly options: SessionOptions,
  ) {
    this.bufferSize = options.bufferSize ?? 128;
    this.maxStreams = options.maxStreams ?? 128;
  }

  /** Tells the client how many packets it may send before waiting. */
  start(): void {
    this.send(encodePacket({ type: 'continue', streamId: 0, remaining: this.bufferSize }));
  }

  get streamCount(): number {
    return this.streams.size;
  }

  handle(bytes: Uint8Array): void {
    let packet;
    try {
      packet = decodePacket(bytes);
    } catch (error) {
      if (error instanceof WispError) this.options.log?.(`bad packet: ${error.message}`);
      return;
    }

    switch (packet.type) {
      case 'connect': {
        const { streamId } = packet;
        if (streamId === 0 || this.streams.has(streamId)) {
          this.closeStream(streamId, CloseReason.InvalidInfo);
          return;
        }
        if (packet.streamType !== StreamType.Tcp) {
          this.closeStream(streamId, CloseReason.InvalidInfo);
          return;
        }
        if (this.streams.size >= this.maxStreams) {
          this.closeStream(streamId, CloseReason.Throttled);
          return;
        }
        const stream: Stream = { socket: null, pending: [], received: 0, closed: false };
        this.streams.set(streamId, stream);
        void this.open(streamId, stream, packet.hostname, packet.port);
        return;
      }
      case 'data': {
        const stream = this.streams.get(packet.streamId);
        if (!stream) return;
        stream.received++;
        if (stream.socket) {
          stream.socket.write(packet.data);
          this.acknowledge(packet.streamId, stream);
        } else {
          // Copy: the WebSocket may reuse the underlying buffer.
          stream.pending.push(packet.data.slice());
        }
        return;
      }
      case 'close': {
        const stream = this.streams.get(packet.streamId);
        if (!stream) return;
        stream.closed = true;
        this.streams.delete(packet.streamId);
        stream.socket?.destroy();
        return;
      }
      case 'continue':
        // Only servers send CONTINUE.
        return;
    }
  }

  /** Closes every stream, e.g. when the WebSocket goes away. */
  end(): void {
    this.ended = true;
    if (this.drainTimer) clearInterval(this.drainTimer);
    for (const stream of this.streams.values()) {
      stream.closed = true;
      stream.socket?.destroy();
    }
    this.streams.clear();
  }

  private async open(streamId: number, stream: Stream, host: string, port: number) {
    let socket: Socket;
    try {
      socket = await this.options.connect(host, port);
    } catch (error) {
      const reason =
        error instanceof ConnectError ? CLOSE_REASONS[error.kind] : CloseReason.NetworkError;
      this.options.log?.(`stream ${streamId} to ${host}:${port} failed: ${String(error)}`);
      if (!stream.closed) this.closeStream(streamId, reason);
      return;
    }
    if (stream.closed || this.ended) {
      socket.destroy();
      return;
    }
    stream.socket = socket;
    socket.on('data', (chunk: Buffer) => {
      if (stream.closed) return;
      this.send(encodePacket({ type: 'data', streamId, data: chunk }));
      this.checkBackpressure();
    });
    socket.on('end', () => this.finish(streamId, stream, CloseReason.Voluntary));
    socket.on('close', () => this.finish(streamId, stream, CloseReason.Voluntary));
    socket.on('error', () => this.finish(streamId, stream, CloseReason.NetworkError));
    for (const chunk of stream.pending.splice(0)) socket.write(chunk);
    this.acknowledge(streamId, stream);
    socket.resume();
  }

  /** Grants the client more packets once half its window has been used. */
  private acknowledge(streamId: number, stream: Stream) {
    if (stream.received < this.bufferSize / 2 || !stream.socket) return;
    const grant = () => {
      if (stream.closed) return;
      stream.received = 0;
      this.send(encodePacket({ type: 'continue', streamId, remaining: this.bufferSize }));
    };
    if (stream.socket.writableNeedDrain) stream.socket.once('drain', grant);
    else grant();
  }

  private finish(streamId: number, stream: Stream, reason: number) {
    if (stream.closed) return;
    stream.closed = true;
    this.streams.delete(streamId);
    stream.socket?.destroy();
    this.send(encodePacket({ type: 'close', streamId, reason }));
  }

  private closeStream(streamId: number, reason: number) {
    const stream = this.streams.get(streamId);
    if (stream) {
      stream.closed = true;
      this.streams.delete(streamId);
      stream.socket?.destroy();
    }
    this.send(encodePacket({ type: 'close', streamId, reason }));
  }

  /** Pauses reading from sockets while the WebSocket is backed up. */
  private checkBackpressure() {
    const buffered = this.options.bufferedAmount;
    if (!buffered || this.drainTimer || buffered() < HIGH_WATER) return;
    for (const stream of this.streams.values()) stream.socket?.pause();
    this.drainTimer = setInterval(() => {
      if (buffered() > LOW_WATER) return;
      if (this.drainTimer) clearInterval(this.drainTimer);
      this.drainTimer = null;
      for (const stream of this.streams.values()) stream.socket?.resume();
    }, 25);
  }
}
