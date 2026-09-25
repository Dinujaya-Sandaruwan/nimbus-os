import { describe, expect, it } from 'vitest';

import { CloseReason, decodePacket, encodePacket, StreamType, WispError } from './protocol.js';

describe('wisp protocol', () => {
  it('round-trips every packet type', () => {
    const packets = [
      {
        type: 'connect',
        streamId: 7,
        streamType: StreamType.Tcp,
        port: 443,
        hostname: 'example.org',
      },
      { type: 'data', streamId: 7, data: Uint8Array.of(1, 2, 3) },
      { type: 'continue', streamId: 0, remaining: 128 },
      { type: 'close', streamId: 7, reason: CloseReason.Voluntary },
    ] as const;
    for (const packet of packets) {
      expect(decodePacket(encodePacket(packet))).toEqual(packet);
    }
  });

  it('decodes a CONNECT exactly as v86 encodes it', () => {
    // type, stream id 1 (LE), TCP, port 80 (LE), "1.2.3.4"
    const bytes = Uint8Array.of(1, 1, 0, 0, 0, 1, 80, 0, ...new TextEncoder().encode('1.2.3.4'));
    expect(decodePacket(bytes)).toEqual({
      type: 'connect',
      streamId: 1,
      streamType: StreamType.Tcp,
      port: 80,
      hostname: '1.2.3.4',
    });
  });

  it('reads packets from an offset inside a larger buffer', () => {
    const packet = encodePacket({ type: 'continue', streamId: 3, remaining: 9 });
    const padded = new Uint8Array(packet.length + 4);
    padded.set(packet, 4);
    expect(decodePacket(padded.subarray(4))).toEqual({
      type: 'continue',
      streamId: 3,
      remaining: 9,
    });
  });

  it('rejects malformed packets', () => {
    expect(() => decodePacket(Uint8Array.of(2, 0, 0))).toThrow(WispError);
    expect(() => decodePacket(Uint8Array.of(9, 0, 0, 0, 0))).toThrow(/Unknown packet type/);
    expect(() => decodePacket(Uint8Array.of(1, 0, 0, 0, 0, 7, 80, 0))).toThrow(/stream type/);
    expect(() => decodePacket(Uint8Array.of(3, 0, 0, 0, 0, 1))).toThrow(/too short/);
    expect(() => decodePacket(Uint8Array.of(1, 0, 0, 0, 0, 1, 80, 0, 0xff))).toThrow(/UTF-8/);
  });
});
