import { describe, expect, it } from 'vitest';

import {
  buildQuery,
  buildReply,
  DnsFormatError,
  parseMessage,
  RecordType,
  ResponseCode,
} from './message.js';

describe('dns message', () => {
  it('parses a query', () => {
    const query = parseMessage(buildQuery(0x1234, 'dl-cdn.alpinelinux.org'));
    expect(query.id).toBe(0x1234);
    expect(query.questions).toEqual([
      { name: 'dl-cdn.alpinelinux.org', type: RecordType.A, class: 1 },
    ]);
  });

  it('builds address replies that parse back', () => {
    const query = parseMessage(buildQuery(7, 'repo.test'));
    const reply = parseMessage(buildReply(query, { addresses: ['10.0.0.5', '10.0.0.6'], ttl: 60 }));
    expect(reply.id).toBe(7);
    expect(reply.flags & 0x8000).toBe(0x8000);
    expect(reply.rcode).toBe(ResponseCode.NoError);
    expect(reply.answers).toEqual([
      { name: 'repo.test', type: RecordType.A, ttl: 60, data: '10.0.0.5' },
      { name: 'repo.test', type: RecordType.A, ttl: 60, data: '10.0.0.6' },
    ]);
  });

  it('answers AAAA questions with no records', () => {
    const query = parseMessage(buildQuery(8, 'repo.test', RecordType.AAAA));
    const reply = parseMessage(buildReply(query, { addresses: ['10.0.0.5'] }));
    expect(reply.answers).toEqual([]);
    expect(reply.rcode).toBe(ResponseCode.NoError);
  });

  it('builds error replies', () => {
    const query = parseMessage(buildQuery(9, 'nowhere.test'));
    expect(parseMessage(buildReply(query, { rcode: ResponseCode.NXDomain })).rcode).toBe(
      ResponseCode.NXDomain,
    );
  });

  it('follows compression pointers in CNAME and AAAA answers', () => {
    // Reply for www.example.org: CNAME to example.org, then an AAAA record.
    // prettier-ignore
    const bytes = Uint8Array.from([
      0, 1, 0x81, 0x80, 0, 1, 0, 2, 0, 0, 0, 0,
      3, 119, 119, 119, 7, 101, 120, 97, 109, 112, 108, 101, 3, 111, 114, 103, 0, 0, 28, 0, 1,
      0xc0, 12, 0, 5, 0, 1, 0, 0, 0, 60, 0, 2, 0xc0, 16,
      0xc0, 16, 0, 28, 0, 1, 0, 0, 0, 60, 0, 16,
      0x26, 0x06, 0x47, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x11, 0x11,
    ]);
    const message = parseMessage(bytes);
    expect(message.answers).toEqual([
      { name: 'www.example.org', type: RecordType.CNAME, ttl: 60, data: 'example.org' },
      { name: 'example.org', type: RecordType.AAAA, ttl: 60, data: '2606:4700::1111' },
    ]);
  });

  it('rejects truncated and looping messages', () => {
    expect(() => parseMessage(Uint8Array.of(0, 1))).toThrow(DnsFormatError);
    const loop = Uint8Array.from([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0xc0, 12, 0, 1, 0, 1]);
    expect(() => parseMessage(loop)).toThrow(/pointers/);
  });
});
