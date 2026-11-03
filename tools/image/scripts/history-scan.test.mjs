import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

import { scanHistory } from './history-scan.mjs';

const dirs = [];
after(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'history-scan-'));
  dirs.push(dir);
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', dir, ...args], {
      stdio: 'pipe',
    });
  git('init', '-q');
  const commit = (name, text) => {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
    git('add', name);
    git('commit', '-qm', name);
  };
  return { dir, git, commit };
}

test('passes a repository with nothing to hide', async () => {
  const { dir, commit } = repo();
  commit('main.js', 'console.log("hello");\n');
  assert.deepEqual(await scanHistory(dir), []);
});

test('lets named sample data through, but still reads it for credentials', async () => {
  const { dir, commit } = repo();
  commit('samples/access.log', 'GET / 200\n');
  commit('other.log', 'GET / 500\n');
  assert.deepEqual(await scanHistory(dir, { samples: ['samples/access.log'] }), [
    'data file other.log',
  ]);

  const leaky = repo();
  leaky.commit('samples/access.log', `password = 'correct-horse'\n`);
  assert.deepEqual(await scanHistory(leaky.dir, { samples: ['samples/access.log'] }), [
    'password or key in code',
  ]);
});

test('finds a password that a later commit removed', async () => {
  const { dir, commit } = repo();
  commit('db.php', `$password = 'correct-horse';\n`);
  commit('db.php', `$password = getenv('DB');\n`);
  assert.deepEqual(await scanHistory(dir), ['password or key in code']);
});

test('finds a password in a commit nothing points to any more', async () => {
  const { dir, git, commit } = repo();
  commit('a.js', 'one\n');
  commit('db.php', `$password = 'correct-horse';\n`);
  git('reset', '--hard', '-q', 'HEAD~1');
  assert.ok((await scanHistory(dir)).includes('password or key in code'));
});

test('names credential and data files that were ever committed, not their contents', async () => {
  const { dir, git, commit } = repo();
  commit('.env', 'nothing to see\n');
  commit('vault.db', 'rows\n');
  git('rm', '-q', '.env', 'vault.db');
  git('commit', '-qm', 'remove');
  assert.deepEqual(await scanHistory(dir), ['credential file .env', 'data file vault.db']);
});

test('finds a login in a remote address', async () => {
  const { dir, git, commit } = repo();
  commit('a.js', 'one\n');
  git('remote', 'add', 'origin', 'https://me:abcdef@example.com/a.git');
  assert.deepEqual(await scanHistory(dir), ['login in a remote address']);
});

test('lets a documented demo password through', async () => {
  const { dir, commit } = repo();
  commit('config.php', `$password = 'mayura-admin';\n`);
  assert.deepEqual(await scanHistory(dir, { keep: ['mayura-admin'] }), []);
});
