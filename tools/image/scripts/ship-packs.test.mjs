import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { shipPacks } from './ship-packs.mjs';

const SONG = `${'a'.repeat(24)}.mp3`;
const BLOB = `${'b'.repeat(24)}.bin.zst`;

function setUp(t) {
  const root = mkdtempSync(join(tmpdir(), 'pepol-ship-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const webApp = join(root, 'web');
  const to = join(root, 'dist');
  const pack = join(webApp, '.music-pack');
  mkdirSync(join(pack, 'work'), { recursive: true });
  for (const name of ['version.txt', 'index.json.gz', SONG, BLOB, 'notes.txt', 'work/own.mp3']) {
    writeFileSync(join(pack, name), name);
  }
  return { webApp, to };
}

test('copies what machines fetch and nothing else', async (t) => {
  const { webApp, to } = setUp(t);
  const [shipped] = await shipPacks({ to, webApp, packs: ['music'] });
  assert.equal(shipped.files, 4);
  assert.deepEqual(
    readdirSync(join(to, 'images', 'music')).sort(),
    [SONG, BLOB, 'index.json.gz', 'version.txt'].sort(),
  );
});

test('takes away what an older copy held', async (t) => {
  const { webApp, to } = setUp(t);
  const old = join(to, 'images', 'music', `${'c'.repeat(24)}.mp3`);
  mkdirSync(join(to, 'images', 'music'), { recursive: true });
  writeFileSync(old, 'old');
  await shipPacks({ to, webApp, packs: ['music'] });
  assert.ok(!existsSync(old));
});

test('copies nothing when a pack has not been made', async (t) => {
  const { webApp, to } = setUp(t);
  await assert.rejects(
    shipPacks({ to, webApp, packs: ['music', 'books'] }),
    /no books pack yet: run pnpm image:books/,
  );
  assert.ok(!existsSync(to));
});
