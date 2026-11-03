#!/usr/bin/env node
// Turns picture subtitles into a .srt file, on a Mac, with subtitle-ocr.swift.
//
// Usage: node tools/image/scripts/ocr-subtitles.mjs <film.sup> <out.srt>
import { execFile as execFileCb } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { greyPng, readSubtitles, toSrt } from './pgs.mjs';

const execFile = promisify(execFileCb);
const here = dirname(fileURLToPath(import.meta.url));
const [from, to] = process.argv.slice(2);
if (!from || !to) {
  console.error('Usage: ocr-subtitles.mjs <film.sup> <out.srt>');
  process.exit(1);
}

const work = await mkdtemp(join(tmpdir(), 'subtitle-ocr-'));
try {
  const cues = readSubtitles(await readFile(from));
  for (const [index, cue] of cues.entries()) {
    await writeFile(join(work, `${index}.png`), greyPng(cue.width, cue.height, cue.image));
  }
  const tool = join(work, 'ocr');
  await execFile('swiftc', ['-O', join(here, 'subtitle-ocr.swift'), '-o', tool]);
  const { stdout } = await execFile(tool, [work], { maxBuffer: 64 * 1024 * 1024 });
  const read = new Map(
    stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
      .map(({ name, text }) => [name, text]),
  );
  const texts = cues.map((cue, index) => ({
    start: cue.start,
    end: cue.end,
    text: read.get(`${index}.png`) ?? '',
  }));
  await writeFile(to, toSrt(texts));
  // Counts only: the words stay in the file.
  console.log(`${cues.length} subtitles, ${texts.filter((c) => c.text).length} read`);
} finally {
  await rm(work, { recursive: true, force: true });
}
