import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SOURCE = join(__dirname, '..');

function styleSheets(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return styleSheets(path);
    return entry.name.endsWith('.css') ? [path] : [];
  });
}

describe('frosted glass', () => {
  it('is written only as backdrop-filter, or the production build loses it in Chrome', () => {
    const prefixed = styleSheets(SOURCE).filter((path) =>
      readFileSync(path, 'utf8').includes('-webkit-backdrop-filter'),
    );
    expect(prefixed).toEqual([]);
  });
});
