import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the pack knows every project the desktop locks', () => {
  const source = read('../../../apps/web/src/system/locks/folders.ts');
  const list = /const PROJECTS = \[([\s\S]*?)\];/.exec(source)?.[1] ?? '';
  const locked = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const config = JSON.parse(read('../projects.config.json'));

  assert.ok(locked.length > 0);
  assert.deepEqual([...config.lockedProjects].sort(), locked.sort());
});

test('every locked project sits in a folder that gets packed', () => {
  const config = JSON.parse(read('../projects.config.json'));
  for (const project of config.lockedProjects) {
    const [folder] = project.split('/');
    assert.ok(config.folders.includes(folder), project);
  }
});
