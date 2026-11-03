import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  documentSources,
  EMPTY_FOLDERS,
  fileSkipReason,
  folderSkipReason,
  looseFilesIn,
  MAX_FILE,
} from './documents.mjs';

test('takes the folders the owner named, under the names they gave', () => {
  const sources = documentSources('/d');
  assert.deepEqual(
    sources.map((source) => source.name),
    ['Knowledge', 'My Notes', 'CaissaChess', 'For School', 'Design Tools', 'For University'],
  );
  assert.equal(sources[1].from, '/d/My-Notess');
  assert.equal(sources[5].from, '/d/User Files (Dinujaya)/For Univercity');
  assert.deepEqual(EMPTY_FOLDERS, ['Aventrix Digital', 'IEEE Society']);
});

test('reads a list of single files, one path per line', () => {
  const list = '# books\n~/Some Folder/a file.pdf\n\n  /elsewhere/b.pdf  \n~other/c.pdf\n';
  assert.deepEqual(looseFilesIn(list, '/home/me'), [
    '/home/me/Some Folder/a file.pdf',
    '/elsewhere/b.pdf',
    '~other/c.pdf',
  ]);
  assert.deepEqual(looseFilesIn('', '/home/me'), []);
});

test('keeps a vault settings folder but not version history or installed code', () => {
  assert.equal(folderSkipReason('.obsidian'), null);
  assert.equal(folderSkipReason('Agreement-templates'), null);
  assert.equal(folderSkipReason('.git'), 'version history');
  assert.equal(folderSkipReason('node_modules'), 'generated or installed');
  assert.equal(folderSkipReason('__pycache__'), 'generated or installed');
  assert.equal(folderSkipReason('.venv'), 'generated or installed');
});

test('keeps documents and archives but not credentials or huge files', () => {
  assert.equal(fileSkipReason('notes.md', 10), null);
  assert.equal(fileSkipReason('assignment.zip', 10), null);
  assert.equal(fileSkipReason('.env', 10), 'credentials');
  assert.equal(fileSkipReason('.env.example', 10), null);
  assert.equal(fileSkipReason('.DS_Store', 10), 'system file');
  assert.equal(fileSkipReason('lecture.mp4', MAX_FILE), null);
  assert.equal(fileSkipReason('lecture.mp4', MAX_FILE + 1), 'too large');
});
