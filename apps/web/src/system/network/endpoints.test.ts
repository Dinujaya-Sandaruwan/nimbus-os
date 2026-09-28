import { describe, expect, it } from 'vitest';

import { relayEndpoints } from './endpoints';

describe('relayEndpoints', () => {
  it('defaults to the relay path next to the app', () => {
    expect(relayEndpoints(undefined, 'http://localhost:5173/', '/')).toEqual({
      base: 'http://localhost:5173/relay/',
      wisp: 'wisp://localhost:5173/relay/wisp/',
      dns: 'http://localhost:5173/relay/dns-query',
      health: 'http://localhost:5173/relay/healthz',
      web: 'http://localhost:5173/relay/web',
      webToken: 'http://localhost:5173/relay/web/token',
      files: 'http://localhost:5173/relay/web/fetch',
    });
  });

  it('respects the app base path and HTTPS', () => {
    const endpoints = relayEndpoints('', 'https://example.org/os/index.html', '/os/');
    expect(endpoints?.wisp).toBe('wisps://example.org/os/relay/wisp/');
    expect(endpoints?.dns).toBe('https://example.org/os/relay/dns-query');
  });

  it('uses a configured relay', () => {
    const endpoints = relayEndpoints('https://relay.example.net', 'http://localhost:5173/');
    expect(endpoints?.wisp).toBe('wisps://relay.example.net/wisp/');
    expect(endpoints?.health).toBe('https://relay.example.net/healthz');
  });

  it('can be switched off', () => {
    expect(relayEndpoints('off', 'http://localhost:5173/')).toBeNull();
  });

  it('rejects other schemes', () => {
    expect(() => relayEndpoints('ws://relay.example', 'http://localhost/')).toThrow(/http/);
  });
});
