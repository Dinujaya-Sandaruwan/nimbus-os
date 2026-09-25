#!/usr/bin/env node
/**
 * Builds a small signed Alpine package repository for testing App Center
 * and networking without internet access.
 *
 *   node tools/image/test-repo/make-test-repo.mjs <out-dir> [--next]
 *
 * `--next` publishes a newer nimbus-hello, for testing updates.
 *
 * The output contains `x86/APKINDEX.tar.gz`, the packages and
 * `nimbus-test.rsa.pub`. In the guest, copy the key to /etc/apk/keys/ and
 * add `http://<host>:<port>/` to /etc/apk/repositories.
 *
 * Packages follow the apk v2 format: three concatenated gzip streams
 * (signature, control with .PKGINFO, data), the first two holding tar
 * archives without end-of-archive blocks so they read as one tar.
 */
import { createHash, generateKeyPairSync, createSign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const out = process.argv[2];
const next = process.argv.includes('--next');
if (!out) {
  console.error('usage: make-test-repo.mjs <out-dir> [--next]');
  process.exit(1);
}
const ARCH = 'x86';
const KEY_NAME = 'nimbus-test.rsa.pub';
const BUILD_DATE = 1758758400; // fixed so rebuilds are reproducible

/* ---------------------------------------------------------------- tar */

function octal(value, length) {
  return value.toString(8).padStart(length - 1, '0') + '\0';
}

function header(name, size, { mode = 0o644, type = '0' } = {}) {
  const block = Buffer.alloc(512);
  block.write(name, 0, 100, 'utf8');
  block.write(octal(mode, 8), 100);
  block.write(octal(0, 8), 108); // uid
  block.write(octal(0, 8), 116); // gid
  block.write(octal(size, 12), 124);
  block.write(octal(BUILD_DATE, 12), 136);
  block.write('        ', 148); // checksum placeholder
  block.write(type, 156);
  block.write('ustar\0', 257);
  block.write('00', 263);
  block.write('root', 265);
  block.write('root', 297);
  let sum = 0;
  for (const byte of block) sum += byte;
  block.write(octal(sum, 7) + ' ', 148);
  return block;
}

function padded(data) {
  const rest = data.length % 512;
  return rest ? Buffer.concat([data, Buffer.alloc(512 - rest)]) : data;
}

function paxRecord(key, value) {
  // "<length> <key>=<value>\n" where length counts itself.
  const body = ` ${key}=${value}\n`;
  let length = body.length + 1;
  while (String(length).length + body.length !== length) length++;
  return `${length}${body}`;
}

/** entries: { name, data?, mode?, dir? }; files get apk's SHA1 pax header. */
function tar(entries, { end = true, checksums = false } = {}) {
  const parts = [];
  for (const entry of entries) {
    if (entry.dir) {
      parts.push(header(entry.name.replace(/\/?$/, '/'), 0, { mode: 0o755, type: '5' }));
      continue;
    }
    const data = Buffer.from(entry.data);
    if (checksums) {
      const pax = Buffer.from(
        paxRecord('APK-TOOLS.checksum.SHA1', createHash('sha1').update(data).digest('hex')),
      );
      parts.push(header(`PaxHeader/${entry.name}`.slice(0, 99), pax.length, { type: 'x' }));
      parts.push(padded(pax));
    }
    parts.push(header(entry.name, data.length, { mode: entry.mode ?? 0o644 }));
    parts.push(padded(data));
  }
  if (end) parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

/* ------------------------------------------------------------- signing */

mkdirSync(join(out, ARCH), { recursive: true });
const privatePath = join(out, 'nimbus-test.rsa');
if (!existsSync(privatePath)) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  writeFileSync(join(out, KEY_NAME), publicKey.export({ type: 'spki', format: 'pem' }));
}
const privateKey = readFileSync(privatePath);

function signatureStream(signed) {
  const signature = createSign('sha256').update(signed).sign(privateKey);
  return gzipSync(tar([{ name: `.SIGN.RSA256.${KEY_NAME}`, data: signature }], { end: false }));
}

/* ------------------------------------------------------------ packages */

const script = (body) => `#!/bin/sh\n${body}\n`;

const PACKAGES = [
  {
    name: 'nimbus-hello',
    version: next ? '1.1.0-r0' : '1.0.0-r0',
    description: 'Prints a friendly greeting from the Nimbus test repository',
    license: 'MIT',
    depends: [],
    files: [
      { name: 'usr', dir: true },
      { name: 'usr/bin', dir: true },
      {
        name: 'usr/bin/nimbus-hello',
        mode: 0o755,
        data: script(
          next
            ? 'echo "Hello from an updated package!"'
            : 'echo "Hello from a package installed by App Center!"',
        ),
      },
    ],
  },
  {
    name: 'nimbus-fortune',
    version: '2.1.0-r1',
    description: 'Shows a random fortune; depends on nimbus-hello',
    license: 'MIT',
    depends: ['nimbus-hello'],
    files: [
      { name: 'usr', dir: true },
      { name: 'usr/bin', dir: true },
      {
        name: 'usr/bin/nimbus-fortune',
        mode: 0o755,
        data: script(
          'nimbus-hello\nset -- "Clouds are just fog that learned to fly." "Keep calm and apk add."\nshift $(( $(date +%s) % 2 ))\necho "$1"',
        ),
      },
    ],
  },
  {
    name: 'nimbus-assets',
    version: '0.9.0-r0',
    description: 'A large package for testing download progress',
    license: 'CC0-1.0',
    depends: [],
    files: [
      { name: 'usr', dir: true },
      { name: 'usr/share', dir: true },
      { name: 'usr/share/nimbus-assets', dir: true },
      {
        name: 'usr/share/nimbus-assets/noise.bin',
        // Incompressible, so the download is really this big.
        data: pseudoRandom(6 * 1024 * 1024),
      },
    ],
  },
];

function pseudoRandom(size) {
  const chunks = [];
  let block = createHash('sha512').update('nimbus').digest();
  for (let total = 0; total < size; total += block.length) {
    chunks.push(block);
    block = createHash('sha512').update(block).digest();
  }
  return Buffer.concat(chunks).subarray(0, size);
}

const index = [];
for (const pkg of PACKAGES) {
  const data = gzipSync(tar(pkg.files, { checksums: true }), { level: 9 });
  const installed = pkg.files.reduce((sum, f) => sum + (f.data ? Buffer.byteLength(f.data) : 0), 0);
  const pkginfo = [
    '# Generated by the Nimbus test repository builder',
    `pkgname = ${pkg.name}`,
    `pkgver = ${pkg.version}`,
    `pkgdesc = ${pkg.description}`,
    'url = https://github.com/GalacticGazelle/browser-os',
    `builddate = ${BUILD_DATE}`,
    'packager = Nimbus OS <nimbus@example.invalid>',
    `size = ${installed}`,
    `arch = ${ARCH}`,
    `origin = ${pkg.name}`,
    `license = ${pkg.license}`,
    ...pkg.depends.map((d) => `depend = ${d}`),
    `datahash = ${createHash('sha256').update(data).digest('hex')}`,
    '',
  ].join('\n');
  const control = gzipSync(tar([{ name: '.PKGINFO', data: pkginfo }], { end: false }), {
    level: 9,
  });
  const file = Buffer.concat([signatureStream(control), control, data]);
  const fileName = `${pkg.name}-${pkg.version}.apk`;
  writeFileSync(join(out, ARCH, fileName), file);
  index.push(
    [
      `C:Q1${createHash('sha1').update(control).digest('base64')}`,
      `P:${pkg.name}`,
      `V:${pkg.version}`,
      `A:${ARCH}`,
      `S:${file.length}`,
      `I:${installed}`,
      `T:${pkg.description}`,
      'U:https://github.com/GalacticGazelle/browser-os',
      `L:${pkg.license}`,
      `o:${pkg.name}`,
      `t:${BUILD_DATE}`,
      ...(pkg.depends.length ? [`D:${pkg.depends.join(' ')}`] : []),
      '',
    ].join('\n'),
  );
  console.log(`${fileName} (${file.length} bytes)`);
}

const indexTar = gzipSync(
  tar([
    { name: 'DESCRIPTION', data: 'nimbus-test' },
    { name: 'APKINDEX', data: `${index.join('\n')}\n` },
  ]),
  { level: 9 },
);
writeFileSync(
  join(out, ARCH, 'APKINDEX.tar.gz'),
  Buffer.concat([signatureStream(indexTar), indexTar]),
);
console.log(`index and key written to ${out}`);
