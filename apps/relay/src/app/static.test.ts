import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { APP_CSP, cacheControl, contentType, fileFor } from './static.js';

describe('fileFor', () => {
  const root = join('/srv', 'nimbus', 'web');

  it('maps paths into the folder', () => {
    // The folder itself (with a trailing separator); it is then served as index.html.
    expect(fileFor(root, '/')).toBe(join(root, '/'));
    expect(fileFor(root, '/assets/app.js')).toBe(join(root, 'assets', 'app.js'));
    expect(fileFor(root, '/images/My%20File.bin')).toBe(join(root, 'images', 'My File.bin'));
  });

  it('refuses paths that leave the folder or are malformed', () => {
    expect(fileFor(root, '/../secret')).toBeNull();
    expect(fileFor(root, '/assets/../../web-other/x')).toBeNull();
    expect(fileFor(root, '/%2e%2e/%2e%2e/etc/passwd')).toBeNull();
    expect(fileFor(root, '/a%00b')).toBeNull();
    expect(fileFor(root, '/%E0%A4%A')).toBeNull();
  });

  it('allows dots inside names', () => {
    expect(fileFor(root, '/assets/..hidden..js')).toBe(join(root, 'assets', '..hidden..js'));
  });
});

describe('contentType', () => {
  it('knows the types the desktop ships', () => {
    expect(contentType('x/index.html')).toBe('text/html; charset=utf-8');
    expect(contentType('a/v86.WASM')).toBe('application/wasm');
    expect(contentType('b/font.woff2')).toBe('font/woff2');
    expect(contentType('c/0a1b.bin.zst')).toBe('application/octet-stream');
    expect(contentType('images/bzImage')).toBe('application/octet-stream');
  });
});

describe('cacheControl', () => {
  it('keeps content-named files forever and revalidates the rest', () => {
    expect(cacheControl('/assets/index-abc123.js')).toMatch(/immutable/);
    expect(cacheControl('/images/rootfs/0a1b2c.bin.zst')).toMatch(/immutable/);
    expect(cacheControl('/images/manifest.json')).toBe('no-cache');
    expect(cacheControl('/')).toBe('no-cache');
  });
});

describe('APP_CSP', () => {
  it('is the policy the deployment guide gives, so Music’s player works in both', () => {
    const guide = readFileSync(new URL('../../../../docs/deploy.md', import.meta.url), 'utf8');
    const given = [...guide.matchAll(/Content-Security-Policy "([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(given.length).toBeGreaterThanOrEqual(2);
    for (const policy of given) expect(policy).toBe(APP_CSP);
  });
});
