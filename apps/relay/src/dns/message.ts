/**
 * Just enough of the DNS wire format (RFC 1035) for the relay: reading
 * questions and address answers, and writing simple replies.
 */

export const RecordType = { A: 1, CNAME: 5, AAAA: 28 } as const;
export const ResponseCode = { NoError: 0, FormErr: 1, ServFail: 2, NXDomain: 3 } as const;

export interface Question {
  name: string;
  type: number;
  class: number;
}

export interface Answer {
  name: string;
  type: number;
  ttl: number;
  /** Dotted or colon address for A/AAAA, target name for CNAME. */
  data: string;
}

export interface DnsMessage {
  id: number;
  flags: number;
  rcode: number;
  questions: Question[];
  answers: Answer[];
}

export class DnsFormatError extends Error {}

function readName(view: DataView, start: number): { name: string; next: number } {
  const labels: string[] = [];
  let offset = start;
  let next = -1;
  for (let jumps = 0; jumps < 64; jumps++) {
    if (offset >= view.byteLength) throw new DnsFormatError('Name runs past the message');
    const length = view.getUint8(offset);
    if (length === 0) {
      if (next === -1) next = offset + 1;
      return { name: labels.join('.'), next };
    }
    if ((length & 0xc0) === 0xc0) {
      if (offset + 1 >= view.byteLength) throw new DnsFormatError('Truncated pointer');
      if (next === -1) next = offset + 2;
      offset = ((length & 0x3f) << 8) | view.getUint8(offset + 1);
      continue;
    }
    if (offset + 1 + length > view.byteLength)
      throw new DnsFormatError('Label runs past the message');
    labels.push(
      String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + offset + 1, length)),
    );
    offset += 1 + length;
  }
  throw new DnsFormatError('Too many compression pointers');
}

function formatIpv6(bytes: Uint8Array): string {
  const groups: string[] = [];
  for (let i = 0; i < 16; i += 2)
    groups.push((((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0)).toString(16));
  return groups.join(':').replace(/(^|:)0(:0)+(:|$)/, '::');
}

export function parseMessage(bytes: Uint8Array): DnsMessage {
  if (bytes.length < 12) throw new DnsFormatError('Message too short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const id = view.getUint16(0);
  const flags = view.getUint16(2);
  const qdcount = view.getUint16(4);
  const ancount = view.getUint16(6);
  let offset = 12;

  const questions: Question[] = [];
  for (let i = 0; i < qdcount; i++) {
    const { name, next } = readName(view, offset);
    if (next + 4 > bytes.length) throw new DnsFormatError('Truncated question');
    questions.push({ name, type: view.getUint16(next), class: view.getUint16(next + 2) });
    offset = next + 4;
  }

  const answers: Answer[] = [];
  for (let i = 0; i < ancount; i++) {
    const { name, next } = readName(view, offset);
    if (next + 10 > bytes.length) throw new DnsFormatError('Truncated answer');
    const type = view.getUint16(next);
    const ttl = view.getUint32(next + 4);
    const length = view.getUint16(next + 8);
    const dataStart = next + 10;
    if (dataStart + length > bytes.length) throw new DnsFormatError('Truncated record data');
    const raw = bytes.subarray(dataStart, dataStart + length);
    if (type === RecordType.A && length === 4) {
      answers.push({ name, type, ttl, data: [...raw].join('.') });
    } else if (type === RecordType.AAAA && length === 16) {
      answers.push({ name, type, ttl, data: formatIpv6(raw) });
    } else if (type === RecordType.CNAME) {
      answers.push({ name, type, ttl, data: readName(view, dataStart).name });
    }
    offset = dataStart + length;
  }

  return { id, flags, rcode: flags & 0x0f, questions, answers };
}

function writeName(name: string): number[] {
  const out: number[] = [];
  for (const label of name.split('.').filter(Boolean)) {
    const bytes = [...new TextEncoder().encode(label)];
    if (bytes.length > 63) throw new DnsFormatError('Label too long');
    out.push(bytes.length, ...bytes);
  }
  out.push(0);
  return out;
}

/**
 * A reply to `query` with the given IPv4 answers (for its first question)
 * or error code.
 */
export function buildReply(
  query: DnsMessage,
  options: { addresses?: string[]; rcode?: number; ttl?: number },
): Uint8Array {
  const question = query.questions[0];
  const addresses = question?.type === RecordType.A ? (options.addresses ?? []) : [];
  const rcode = options.rcode ?? ResponseCode.NoError;
  const out: number[] = [];
  const u16 = (n: number) => out.push((n >> 8) & 0xff, n & 0xff);
  const u32 = (n: number) =>
    out.push((n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff);

  u16(query.id);
  // QR, copy opcode and RD, set RA, then the response code.
  u16(0x8000 | (query.flags & 0x7900) | 0x0080 | rcode);
  u16(question ? 1 : 0);
  u16(addresses.length);
  u16(0);
  u16(0);
  if (question) {
    out.push(...writeName(question.name));
    u16(question.type);
    u16(question.class);
  }
  for (const address of addresses) {
    out.push(0xc0, 12); // pointer to the question name
    u16(RecordType.A);
    u16(1);
    u32(options.ttl ?? 300);
    u16(4);
    out.push(...address.split('.').map(Number));
  }
  return Uint8Array.from(out);
}

/** A minimal query, used by tests and health checks. */
export function buildQuery(id: number, name: string, type: number = RecordType.A): Uint8Array {
  return Uint8Array.from([
    id >> 8,
    id & 0xff,
    0x01,
    0x00, // RD
    0,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    ...writeName(name),
    type >> 8,
    type & 0xff,
    0,
    1,
  ]);
}
