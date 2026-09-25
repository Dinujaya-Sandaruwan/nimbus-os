import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadManifest, MISSING_IMAGE_MESSAGE } from './manifest';

function serve(body: string, status = 200, type = 'application/json') {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(body, { status, headers: { 'content-type': type } }))),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const BASE = 'http://localhost/images/';

describe('loadManifest', () => {
  it('loads a manifest', async () => {
    serve(JSON.stringify({ format: 1, alpine: '3.22.6' }));
    await expect(loadManifest(BASE)).resolves.toMatchObject({ alpine: '3.22.6' });
  });

  it('explains a missing image when the server answers 404', async () => {
    serve('Not found', 404, 'text/plain');
    await expect(loadManifest(BASE)).rejects.toThrow(`${MISSING_IMAGE_MESSAGE} (HTTP 404)`);
  });

  it('explains a missing image when the server falls back to index.html', async () => {
    serve('<!doctype html>\n<html lang="en"></html>', 200, 'text/html');
    await expect(loadManifest(BASE)).rejects.toThrow(MISSING_IMAGE_MESSAGE);
  });

  it('reports a damaged manifest', async () => {
    serve('{"format": 1,');
    await expect(loadManifest(BASE)).rejects.toThrow(/damaged/);
  });

  it('refuses manifests of another format', async () => {
    serve(JSON.stringify({ format: 2 }));
    await expect(loadManifest(BASE)).rejects.toThrow(/Unsupported image manifest format 2/);
  });
});
