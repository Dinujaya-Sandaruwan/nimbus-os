/**
 * Wisp v1 framing: every WebSocket message is one packet made of a type
 * byte, a little-endian stream id and a payload. See
 * https://github.com/MercuryWorkshop/wisp-protocol.
 */

export const PacketType = {
  Connect: 0x01,
  Data: 0x02,
  Continue: 0x03,
  Close: 0x04,
} as const;

export const StreamType = {
  Tcp: 0x01,
  Udp: 0x02,
} as const;
export type StreamType = (typeof StreamType)[keyof typeof StreamType];

export const CloseReason = {
  Unknown: 0x01,
  Voluntary: 0x02,
  NetworkError: 0x03,
  InvalidInfo: 0x41,
  UnreachableHost: 0x42,
  Timeout: 0x43,
  Refused: 0x44,
  TcpTimeout: 0x47,
  Blocked: 0x48,
  Throttled: 0x49,
  ClientError: 0x81,
} as const;

export type WispPacket =
  | { type: 'connect'; streamId: number; streamType: StreamType; port: number; hostname: string }
  | { type: 'data'; streamId: number; data: Uint8Array }
  | { type: 'continue'; streamId: number; remaining: number }
  | { type: 'close'; streamId: number; reason: number };

export class WispError extends Error {}

const HEADER = 5;
const decoder = new TextDecoder('utf-8', { fatal: true });
const encoder = new TextEncoder();

export function decodePacket(bytes: Uint8Array): WispPacket {
  if (bytes.length < HEADER) throw new WispError('Packet too short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const streamId = view.getUint32(1, true);
  const payload = bytes.subarray(HEADER);

  switch (bytes[0]) {
    case PacketType.Connect: {
      if (payload.length < 3) throw new WispError('CONNECT packet too short');
      const streamType = payload[0];
      if (streamType !== StreamType.Tcp && streamType !== StreamType.Udp) {
        throw new WispError(`Unknown stream type ${String(streamType)}`);
      }
      const port = view.getUint16(HEADER + 1, true);
      let hostname: string;
      try {
        hostname = decoder.decode(payload.subarray(3));
      } catch {
        throw new WispError('Hostname is not valid UTF-8');
      }
      return { type: 'connect', streamId, streamType, port, hostname };
    }
    case PacketType.Data:
      return { type: 'data', streamId, data: payload };
    case PacketType.Continue:
      if (payload.length < 4) throw new WispError('CONTINUE packet too short');
      return { type: 'continue', streamId, remaining: view.getUint32(HEADER, true) };
    case PacketType.Close:
      if (payload.length < 1) throw new WispError('CLOSE packet too short');
      return { type: 'close', streamId, reason: payload[0] ?? CloseReason.Unknown };
    default:
      throw new WispError(`Unknown packet type ${String(bytes[0])}`);
  }
}

export function encodePacket(packet: WispPacket): Uint8Array {
  let payload: Uint8Array;
  let type: number;
  switch (packet.type) {
    case 'connect': {
      const name = encoder.encode(packet.hostname);
      payload = new Uint8Array(3 + name.length);
      payload[0] = packet.streamType;
      new DataView(payload.buffer).setUint16(1, packet.port, true);
      payload.set(name, 3);
      type = PacketType.Connect;
      break;
    }
    case 'data':
      payload = packet.data;
      type = PacketType.Data;
      break;
    case 'continue':
      payload = new Uint8Array(4);
      new DataView(payload.buffer).setUint32(0, packet.remaining, true);
      type = PacketType.Continue;
      break;
    case 'close':
      payload = Uint8Array.of(packet.reason);
      type = PacketType.Close;
      break;
  }
  const bytes = new Uint8Array(HEADER + payload.length);
  bytes[0] = type;
  new DataView(bytes.buffer).setUint32(1, packet.streamId, true);
  bytes.set(payload, HEADER);
  return bytes;
}
