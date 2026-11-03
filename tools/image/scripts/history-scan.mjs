// Looks through a repository's whole history, including objects nothing points
// to any more, for what the pack would never carry. A deleted password stays in
// .git, compressed where the pack's file scan can't see it.
import { execFile, spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { isPrivateData, isSecretFile, redactCredentials } from './project-filter.mjs';

const run = promisify(execFile);
const BIG_OUTPUT = { maxBuffer: 1 << 29 };
/** Credentials live in small files; don't read a dataset looking for them. */
const MAX_SCANNED = 2 * 1024 * 1024;
/** A remote that was cloned with a token or password in its address. */
const REMOTE_WITH_LOGIN = /:\/\/[^/\s:@]+:[^/\s@]+@/;

/** Every blob small enough to scan, as object names. */
async function scannableBlobs(dir) {
  const args = ['-C', dir, 'cat-file', '--batch-all-objects', '--batch-check'];
  const { stdout } = await run('git', args, BIG_OUTPUT);
  return stdout.split('\n').flatMap((line) => {
    const [sha, type, size] = line.split(' ');
    return type === 'blob' && Number(size) <= MAX_SCANNED ? [sha] : [];
  });
}

/** Calls back with the contents of each blob, read in one git process. */
function readBlobs(dir, shas, onBlob) {
  return new Promise((resolve, reject) => {
    const git = spawn('git', ['-C', dir, 'cat-file', '--batch']);
    let pending = Buffer.alloc(0);
    git.stdout.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      for (;;) {
        const lineEnd = pending.indexOf(10);
        if (lineEnd < 0) return;
        const size = Number(pending.toString('latin1', 0, lineEnd).split(' ')[2]);
        const end = lineEnd + 1 + size + 1;
        if (pending.length < end) return;
        onBlob(pending.subarray(lineEnd + 1, end - 1));
        pending = pending.subarray(end);
      }
    });
    git.on('error', reject);
    git.on('close', (code) => (code ? reject(new Error(`git exited with ${code}`)) : resolve()));
    git.stdin.end(`${shas.join('\n')}\n`);
  });
}

/**
 * What in a repository's history keeps its .git out of the pack: a list of kinds
 * of credential and of file names, never the values. Empty means it can travel.
 * `samples` names data files that are invented; their contents are still scanned.
 */
export async function scanHistory(dir, { keep = [], samples = [] } = {}) {
  const found = new Set();
  const config = await readFile(join(dir, '.git', 'config'), 'utf8').catch(() => '');
  if (REMOTE_WITH_LOGIN.test(config)) found.add('login in a remote address');

  const args = ['-C', dir, 'log', '--all', '--name-only', '--format='];
  const { stdout } = await run('git', args, BIG_OUTPUT).catch(() => ({ stdout: '' }));
  for (const path of new Set(stdout.split('\n'))) {
    const name = path.split('/').pop();
    if (!name) continue;
    if (isSecretFile(name)) found.add(`credential file ${path}`);
    else if (isPrivateData(name) && !samples.includes(path)) found.add(`data file ${path}`);
  }

  const shas = await scannableBlobs(dir);
  if (shas.length) {
    await readBlobs(dir, shas, (data) => {
      for (const kind of redactCredentials('', data, { keep })?.kinds ?? []) found.add(kind);
    });
  }
  return [...found].sort();
}
