import { describe, expect, it } from 'vitest';

import { isCarried, readManifest } from './folder-manifest';

const manifest = (fields: object) =>
  JSON.stringify({ name: 'a', publisher: 'b', engines: { vscode: '^1.90.0' }, ...fields });

describe('readManifest', () => {
  it('takes a web extension and names it', () => {
    const result = readManifest(manifest({ browser: './x.js', displayName: 'Tidy' }));
    expect(result).toMatchObject({ title: 'Tidy', hasCode: true, manifest: { browser: './x.js' } });
  });

  it('takes an extension with no code, such as snippets', () => {
    expect(readManifest(manifest({}))).toMatchObject({ title: 'a', hasCode: false });
  });

  it('says why when a folder is not one it can run', () => {
    expect(readManifest('{')).toHaveProperty('problem');
    expect(readManifest('{"name":"site"}')).toHaveProperty('problem');
    expect(readManifest(manifest({ main: './x.js' }))).toMatchObject({
      problem: expect.stringContaining('browser') as string,
    });
  });
});

describe('isCarried', () => {
  it('leaves out Git and dependencies, and nothing else', () => {
    expect(isCarried('.git')).toBe(false);
    expect(isCarried('node_modules')).toBe(false);
    expect(isCarried('dist')).toBe(true);
  });
});
