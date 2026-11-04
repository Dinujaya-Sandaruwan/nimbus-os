import assert from 'node:assert/strict';
import test from 'node:test';

import { AUDIO_FILE, chooseSongs, tidyName } from './music.mjs';

test('takes the download site off a song name', () => {
  assert.equal(tidyName('y2mate.com - Some Song.mp3'), 'Some Song.mp3');
  assert.equal(tidyName('Y2Mate.is - Some Song.mp3'), 'Some Song.mp3');
  assert.equal(tidyName('Some Band - Some Song.mp3'), 'Some Band - Some Song.mp3');
});

test('takes what a video title says about the video off a song name', () => {
  assert.equal(tidyName('Some Band - Some Song (official video).mp3'), 'Some Band - Some Song.mp3');
  assert.equal(tidyName('Some Song [Official Music Video].mp3'), 'Some Song.mp3');
  assert.equal(tidyName('Some Song (Lyric Video).mp3'), 'Some Song.mp3');
  assert.equal(tidyName('Some Song (Live).mp3'), 'Some Song (Live).mp3');
});

test('closes the gaps a download site leaves where it dropped letters', () => {
  assert.equal(tidyName('y2mate.com - Some  Song   Two .mp3'), 'Some Song Two.mp3');
});

test('gives a song its proper name when it has been told one', () => {
  const chosen = chooseSongs(
    [
      { name: 'y2mate.com - Lost Letters.mp3', hash: 'a' },
      { name: 'Other.mp3', hash: 'b' },
    ],
    { 'y2mate.com - Lost Letters': 'Some Band - Whole Letters' },
  );
  assert.deepEqual(
    chosen.map((song) => song.name),
    ['Some Band - Whole Letters.mp3', 'Other.mp3'],
  );
  assert.throws(() => chooseSongs([{ name: 'A.mp3', hash: 'a' }], { A: 'B/C' }), /slash/);
});

test('knows songs from other files', () => {
  assert.ok(AUDIO_FILE.test('a.MP3'));
  assert.ok(AUDIO_FILE.test('a.flac'));
  assert.ok(!AUDIO_FILE.test('a.mp3.txt'));
  assert.ok(!AUDIO_FILE.test('cover.jpg'));
});

test('keeps one of a song saved twice', () => {
  const chosen = chooseSongs([
    { name: 'y2mate.com - Mix.mp3', hash: 'a' },
    { name: 'y2mate.com - Mix 1.mp3', hash: 'a' },
    { name: 'Other.mp3', hash: 'b' },
  ]);
  assert.deepEqual(
    chosen.map((song) => song.name),
    ['Mix.mp3', 'Other.mp3'],
  );
});

test('keeps both of two songs with one name', () => {
  const chosen = chooseSongs([
    { name: 'Song.mp3', hash: 'a' },
    { name: 'song.mp3', hash: 'b' },
    { name: 'y2mate.com - Song.mp3', hash: 'c' },
  ]);
  assert.deepEqual(
    chosen.map((song) => song.name),
    ['Song.mp3', 'song (2).mp3', 'Song (3).mp3'],
  );
});
