import { describe, expect, it } from 'vitest';

import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses sensible defaults', () => {
    expect(loadConfig({})).toEqual({
      host: '0.0.0.0',
      port: 8787,
      allowedOrigins: [],
      dnsUpstream: 'system',
      hosts: {},
      allowPrivate: false,
      blockedPorts: [25],
      upstreamProxy: null,
      maxStreamsPerClient: 128,
      maxClients: 64,
      web: true,
      appDir: null,
    });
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

  it('parses host overrides', () => {
    expect(
      loadConfig({ RELAY_HOSTS: 'Mirror.LAN=10.0.0.2|10.0.0.3, repo.test=127.0.0.1' }).hosts,
    ).toEqual({ 'mirror.lan': ['10.0.0.2', '10.0.0.3'], 'repo.test': ['127.0.0.1'] });
    expect(() => loadConfig({ RELAY_HOSTS: 'broken' })).toThrow(/Invalid host override/);
    expect(() => loadConfig({ RELAY_HOSTS: 'a=::1' })).toThrow(/IPv4/);
  });

  it('validates the DNS upstream and proxy', () => {
    expect(loadConfig({ RELAY_DNS_UPSTREAM: 'https://dns.example/dns-query' }).dnsUpstream).toBe(
      'https://dns.example/dns-query',
    );
    expect(() => loadConfig({ RELAY_DNS_UPSTREAM: 'tcp://1.1.1.1' })).toThrow(/udp/);
    expect(loadConfig({ RELAY_DNS_UPSTREAM: 'system' }).dnsUpstream).toBe('system');
    expect(loadConfig({ RELAY_DNS_UPSTREAM: 'udp://9.9.9.9:53' }).dnsUpstream).toBe(
      'udp://9.9.9.9:53',
    );
    expect(loadConfig({ RELAY_UPSTREAM_PROXY: 'http://127.0.0.1:3128' }).upstreamProxy?.port).toBe(
      '3128',
    );
    expect(() => loadConfig({ RELAY_UPSTREAM_PROXY: 'socks5://x' })).toThrow(/http/);
  });

  it('reads flags, ports and limits', () => {
    const config = loadConfig({
      RELAY_ALLOW_PRIVATE: 'yes',
      RELAY_BLOCKED_PORTS: '25, 465',
      RELAY_MAX_STREAMS: '10',
      RELAY_MAX_CLIENTS: '2',
    });
    expect(config.allowPrivate).toBe(true);
    expect(config.blockedPorts).toEqual([25, 465]);
    expect(config.maxStreamsPerClient).toBe(10);
    expect(config.maxClients).toBe(2);
    expect(() => loadConfig({ RELAY_MAX_STREAMS: '0' })).toThrow(/stream limit/);
  });
});
