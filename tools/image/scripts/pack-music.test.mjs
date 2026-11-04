import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const script = join(dirname(fileURLToPath(import.meta.url)), 'pack-music.mjs');

function folders(t) {
  const root = mkdtempSync(join(tmpdir(), 'pepol-music-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const from = join(root, 'from');
  const out = join(root, 'out');
  mkdirSync(join(from, 'deeper'), { recursive: true });
  return { from, out };
}

const pack = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
const treeOf = (out) => JSON.parse(gunzipSync(readFileSync(join(out, 'index.json.gz'))));

test('packs songs from any depth as raw files the machine can stream', (t) => {
  const { from, out } = folders(t);
  writeFileSync(join(from, 'y2mate.com - One.mp3'), 'first song');
  writeFileSync(join(from, 'deeper', 'Two.m4a'), 'second song');
  writeFileSync(join(from, 'y2mate.com - One 1.mp3'), 'first song');
  writeFileSync(join(from, 'cover.jpg'), 'not a song');

  const result = pack(`--from=${from}`, `--out=${out}`);
  assert.equal(result.status, 0, result.stderr);

  const { fsroot } = treeOf(out);
  assert.deepEqual(
    fsroot.map((node) => node[0]),
    ['One.mp3', 'Two.m4a'],
  );
  const [one] = fsroot;
  assert.equal(one[1], 'first song'.length);
  assert.match(one[6], /^\.\.\/music\/[0-9a-f]{24}\.mp3$/);
  const stored = one[6].slice('../music/'.length);
  assert.equal(readFileSync(join(out, stored), 'utf8'), 'first song');
  assert.ok(existsSync(join(out, 'version.txt')));
});

test('takes the owner folder in the pack too, and forgets songs no longer there', (t) => {
  const { from, out } = folders(t);
  mkdirSync(join(out, 'work'), { recursive: true });
  writeFileSync(join(out, 'work', 'Kept.mp3'), 'kept');
  writeFileSync(join(from, 'Gone.mp3'), 'gone');
  assert.equal(pack(`--from=${from}`, `--out=${out}`).status, 0);
  const gone = treeOf(out).fsroot.find((node) => node[0] === 'Gone.mp3');
  const stored = join(out, gone[6].slice('../music/'.length));
  assert.ok(existsSync(stored));

  assert.equal(pack(`--out=${out}`).status, 0);
  assert.deepEqual(
    treeOf(out).fsroot.map((node) => node[0]),
    ['Kept.mp3'],
  );
  assert.ok(!existsSync(stored));
  assert.ok(existsSync(join(out, 'work', 'Kept.mp3')));
});

test('leaves everything alone on a dry run, and says so when nothing is found', (t) => {
  const { from, out } = folders(t);
  assert.equal(pack(`--from=${from}`, `--out=${out}`).status, 1);
  writeFileSync(join(from, 'One.mp3'), 'song');
  assert.equal(pack(`--from=${from}`, `--out=${out}`, '--dry-run').status, 0);
  assert.ok(!existsSync(out));
});

test('refuses a folder that is not there', (t) => {
  const { from, out } = folders(t);
  assert.equal(pack(`--from=${join(from, 'nope')}`, `--out=${out}`).status, 1);
});
