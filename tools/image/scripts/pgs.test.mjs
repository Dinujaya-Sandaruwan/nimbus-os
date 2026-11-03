import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

import { decodeRle, greyPng, readSubtitles, srtTime, toSrt } from './pgs.mjs';

function segment(ptsMs, type, body) {
  const head = Buffer.alloc(13);
  head.write('PG', 0, 'latin1');
  head.writeUInt32BE(ptsMs * 90, 2);
  head[10] = type;
  head.writeUInt16BE(body.length, 11);
  return Buffer.concat([head, Buffer.from(body)]);
}

/** A presentation with one object at (x, y), or none. */
function presentation(ptsMs, object) {
  const pcs = Buffer.alloc(object ? 19 : 11);
  pcs[9] = 0; // palette
  pcs[10] = object ? 1 : 0;
  if (object) {
    pcs.writeUInt16BE(0, 11);
    pcs.writeUInt16BE(object.x, 14);
    pcs.writeUInt16BE(object.y, 16);
  }
  return segment(ptsMs, 0x16, pcs);
}

const palette = (ptsMs) =>
  segment(ptsMs, 0x14, [0, 0, /* white */ 1, 235, 128, 128, 255, /* clear */ 2, 16, 128, 128, 0]);

function object(ptsMs, width, height, rle) {
  const body = Buffer.alloc(11 + rle.length);
  body.writeUInt16BE(0, 0);
  body[3] = 0xc0; // first and last piece
  body.writeUIntBE(rle.length + 4, 4, 3);
  body.writeUInt16BE(width, 7);
  body.writeUInt16BE(height, 9);
  Buffer.from(rle).copy(body, 11);
  return segment(ptsMs, 0x15, body);
}

const end = (ptsMs) => segment(ptsMs, 0x80, []);

test('unpacks each kind of run', () => {
  // One pixel of 5; three of colour 0; two of 7; line end.
  const rle = [5, 0, 3, 0, 0x82, 7, 0, 0];
  assert.deepEqual([...decodeRle(rle, 6, 1)], [5, 0, 0, 0, 7, 7]);
  // A long run of 300 pixels of colour 2.
  const long = [0, 0xc1, 0x2c, 2, 0, 0];
  const pixels = decodeRle(long, 300, 1);
  assert.equal(pixels[0], 2);
  assert.equal(pixels[299], 2);
});

test('times a subtitle from when it shows to when the screen clears', () => {
  const data = Buffer.concat([
    presentation(1000, { x: 100, y: 900 }),
    palette(1000),
    object(1000, 2, 1, [1, 2, 0, 0]),
    end(1000),
    presentation(2500),
    end(2500),
  ]);
  const [cue, ...rest] = readSubtitles(data);
  assert.equal(rest.length, 0);
  assert.equal(cue.start, 1000);
  assert.equal(cue.end, 2500);
  assert.equal(cue.y, 900);
  // Margin of 12 all round, and the bright pixel is dark ink on white.
  assert.equal(cue.width, 26);
  assert.equal(cue.height, 25);
  assert.ok(cue.image[12 * 26 + 12] < 40);
  assert.equal(cue.image[12 * 26 + 13], 255);
});

test('writes a valid grey PNG', () => {
  const png = greyPng(2, 1, new Uint8Array([10, 20]));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const idat = png.indexOf('IDAT');
  const size = png.readUInt32BE(idat - 4);
  assert.deepEqual([...inflateSync(png.subarray(idat + 4, idat + 4 + size))], [0, 10, 20]);
});

test('writes .srt times and leaves out empty cues', () => {
  assert.equal(srtTime(3723004), '01:02:03,004');
  assert.equal(
    toSrt([
      { start: 0, end: 1000, text: 'Hello' },
      { start: 1000, end: 2000, text: '  ' },
      { start: 2000, end: 3000, text: 'Bye' },
    ]),
    '1\n00:00:00,000 --> 00:00:01,000\nHello\n\n2\n00:00:02,000 --> 00:00:03,000\nBye\n',
  );
});
