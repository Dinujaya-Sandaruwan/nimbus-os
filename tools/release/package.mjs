#!/usr/bin/env node
/**
 * Builds release/pepol-os-<version>.zip: the built desktop, the Linux
 * image and a launcher. After unzipping, `node start.mjs` runs everything
 * with nothing to install. Needs an image in apps/web/public/images (see
 * tools/image) before it runs.
 *
 * --with-media   puts the owner's books, music and films in it, so ~/Books, ~/Music and
 *                ~/Videos arrive filled. Anyone who can reach the server can download them.
 * --no-zip       stops at the folder: films are too big to zip on most disks.
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';
import yazl from 'yazl';

import { describeShipped, shipPacks } from '../image/scripts/ship-packs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const name = `pepol-os-${version}`;
const outDir = join(root, 'release');
const stage = join(outDir, name);
const zipPath = join(outDir, `${name}.zip`);
const images = join(root, 'apps', 'web', 'public', 'images');

/** Already compressed, so zipping them again only costs time. */
const STORED =
  /\.(zst|woff2?|webp|png|jpe?g|gif|wasm|mkv|mp4|m4v|webm|mov|mp3|m4a|aac|flac|ogg|opus)$|bzImage$/;

const withMedia = process.argv.includes('--with-media');
const noZip = process.argv.includes('--no-zip');

function step(message) {
  console.log(`\n▸ ${message}`);
}

function readme() {
  return `Pepol OS ${version}
${'='.repeat(`Pepol OS ${version}`.length)}

A desktop in your browser, running a real Alpine Linux.


Start
-----

You need Node.js 20 or newer (https://nodejs.org). In this folder, run:

    node start.mjs

Pepol opens in your browser at http://127.0.0.1:4747. Keep the terminal
window open while you use it, and press Ctrl+C there to stop.

Your Linux machine (files, installed programs, settings) is saved in the
browser, so it is still there the next time you start Pepol.


Options
-------

    node start.mjs --port 8000      use another port
    node start.mjs --no-open        don't open the browser
    node start.mjs --host 0.0.0.0   let other devices on your network connect
    node start.mjs --help           show all options


Good to know
------------

- Linux's internet access, App Center installs and the Web app go through
  this program, so they work while it runs.
- Tested in Google Chrome. Other current browsers should work too.
- Starting on another port gives a fresh machine: the browser keeps each
  address's machine separately.
`;
}

function filesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

if (!existsSync(join(images, 'manifest.json'))) {
  console.error(
    '\nThere is no Linux image in apps/web/public/images.\n' +
      'Build one with `sudo pnpm image:build` (x86-64 Linux) or copy one in, then run this again.\n',
  );
  process.exit(1);
}

step('Building the desktop');
execFileSync('pnpm', ['--filter', '@pepol/web', 'build'], {
  cwd: root,
  stdio: 'inherit',
  // The package serves the relay next to the desktop, at the default path.
  env: { ...process.env, VITE_RELAY_URL: '' },
});

step(`Assembling ${relative(root, stage)}`);
rmSync(stage, { recursive: true, force: true });
rmSync(zipPath, { force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(root, 'apps', 'web', 'dist'), join(stage, 'web'), { recursive: true });
if (!existsSync(join(stage, 'web', 'images', 'manifest.json'))) {
  throw new Error('The desktop build does not contain the Linux image');
}

await build({
  entryPoints: [join(root, 'apps', 'relay', 'src', 'start', 'index.ts')],
  outfile: join(stage, 'start.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  define: { __PEPOL_VERSION__: JSON.stringify(version) },
  // ws tries these optional native helpers inside try/catch; without them it
  // uses plain JavaScript.
  external: ['bufferutil', 'utf-8-validate'],
  // Bundled CommonJS code (ws) calls require() for Node's own modules.
  banner: {
    js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);",
  },
  legalComments: 'eof',
  logLevel: 'warning',
});

writeFileSync(join(stage, 'README.txt'), readme());
cpSync(join(root, 'LICENSE'), join(stage, 'LICENSE'));
writeFileSync(
  join(stage, 'package.json'),
  `${JSON.stringify(
    {
      name: 'pepol-os',
      version,
      private: true,
      description: 'Pepol OS: a desktop in your browser, running a real Alpine Linux',
      type: 'module',
      scripts: { start: 'node start.mjs' },
      engines: { node: '>=20' },
    },
    null,
    2,
  )}\n`,
);

if (withMedia) {
  step('Adding the books, music and films');
  for (const entry of await shipPacks({ to: join(stage, 'web') })) {
    console.log(`  ${describeShipped(entry)}`);
  }
  console.log('  Anyone who can reach this server can download these: see docs/deploy.md.');
}

if (noZip) {
  console.log(`\n✓ ${relative(root, stage)}`);
  console.log(`  Try it: cd ${relative(root, stage)} && node start.mjs\n`);
  process.exit(0);
}

step(`Writing ${relative(root, zipPath)}`);
const files = filesIn(stage);
const zip = new yazl.ZipFile();
for (const file of files) {
  const inside = `${name}/${relative(stage, file).split(sep).join('/')}`;
  zip.addFile(file, inside, { compress: !STORED.test(file), mode: 0o100644 });
}
await new Promise((resolve, reject) => {
  zip.outputStream.pipe(createWriteStream(zipPath)).on('close', resolve).on('error', reject);
  zip.end();
});

const megabytes = (statSync(zipPath).size / 1024 / 1024).toFixed(1);
console.log(`\n✓ ${relative(root, zipPath)} (${megabytes} MB, ${files.length} files)`);
console.log(`  Try it: cd ${relative(root, stage)} && node start.mjs\n`);
