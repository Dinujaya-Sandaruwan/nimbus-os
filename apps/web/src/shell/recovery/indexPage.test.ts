import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const page = (name: string) => readFileSync(join(process.cwd(), name), 'utf8');

describe('the pages a release serves', () => {
  it.each(['index.html', 'code.html'])(
    '%s has no inline script for the policy to block',
    (name) => {
      // script-src has no 'unsafe-inline', so an inline script silently never runs on a server.
      for (const [tag] of page(name).matchAll(/<script\b[^>]*>/g)) {
        expect(tag).toMatch(/\bsrc=/);
      }
    },
  );

  it('starts the stuck-loading message before the desktop', () => {
    const html = page('index.html');
    expect(html.indexOf('/preboot.js')).toBeGreaterThan(html.indexOf('id="preboot-help"'));
    expect(html.indexOf('/preboot.js')).toBeLessThan(html.indexOf('/src/main.tsx'));
  });
});
