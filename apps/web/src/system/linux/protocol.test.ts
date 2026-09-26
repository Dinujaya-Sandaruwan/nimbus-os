import { describe, expect, it } from 'vitest';

import { encodeCommand, LineSplitter, parseEvent } from './protocol';

describe('nimbus-wm protocol', () => {
  it('parses events and ignores anything else', () => {
    expect(parseEvent('{"t":"gone","id":4194307}')).toEqual({ t: 'gone', id: 4194307 });
    expect(parseEvent('{"t":"unknown"}')).toBeNull();
    expect(parseEvent('nimbus-wm: cannot connect')).toBeNull();
    expect(parseEvent('42')).toBeNull();
  });

  it('encodes commands with whole pixels', () => {
    expect(encodeCommand({ kind: 'place', id: 7, x: 10.4, y: 20.6, w: 300, h: 200 })).toBe(
      'place 7 10 21 300 200',
    );
    expect(encodeCommand({ kind: 'stack', ids: [3, 2, 1] })).toBe('stack 3 2 1');
    expect(encodeCommand({ kind: 'focus', id: 0 })).toBe('focus 0');
    expect(encodeCommand({ kind: 'sync' })).toBe('sync');
  });

  it('keeps partial lines until they are complete', () => {
    const splitter = new LineSplitter();
    const bytes = (text: string) => new TextEncoder().encode(text);
    expect(splitter.push(bytes('{"t":"gone",'))).toEqual([]);
    expect(splitter.push(bytes('"id":1}\n{"t":"gone","id":2}\n{"t"'))).toEqual([
      '{"t":"gone","id":1}',
      '{"t":"gone","id":2}',
    ]);
  });
});
