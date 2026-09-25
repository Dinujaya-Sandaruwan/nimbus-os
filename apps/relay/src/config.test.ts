import { describe, expect, it } from 'vitest';

import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses sensible defaults', () => {
    expect(loadConfig({})).toEqual({ host: '0.0.0.0', port: 8787, allowedOrigins: [] });
  });

  it('reads the port from RELAY_PORT or PORT', () => {
    expect(loadConfig({ RELAY_PORT: '9000' }).port).toBe(9000);
    expect(loadConfig({ PORT: '9001' }).port).toBe(9001);
  });

  it('rejects invalid ports', () => {
    expect(() => loadConfig({ RELAY_PORT: 'abc' })).toThrow(/Invalid port/);
    expect(() => loadConfig({ RELAY_PORT: '70000' })).toThrow(/Invalid port/);
  });

  it('parses a comma separated origin allow-list', () => {
    expect(
      loadConfig({ RELAY_ALLOWED_ORIGINS: 'https://a.example, https://b.example ,' })
        .allowedOrigins,
    ).toEqual(['https://a.example', 'https://b.example']);
  });
});
