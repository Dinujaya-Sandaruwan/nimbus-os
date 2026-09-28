import { resolve } from 'node:path';

export interface RelayConfig {
  /** Interface to bind the HTTP/WebSocket server to. */
  host: string;
  /** TCP port for the HTTP/WebSocket server. */
  port: number;
  /** Browser origins allowed to connect. An empty list allows any origin. */
  allowedOrigins: string[];
  /** Upstream DNS: `system` (the host's servers), `udp://host:port` or a DNS-over-HTTPS URL. */
  dnsUpstream: string;
  /** Names answered locally, e.g. `mirror.lan=192.168.1.10`. */
  hosts: Record<string, string[]>;
  /** Allow connections to private and loopback addresses (local mirrors, tests). */
  allowPrivate: boolean;
  /** Destination ports that are always refused. */
  blockedPorts: number[];
  /** HTTP proxy (with CONNECT) the relay must use to reach the internet. */
  upstreamProxy: URL | null;
  /** Streams a single client may have open at once. */
  maxStreamsPerClient: number;
  /** Simultaneous WebSocket clients. */
  maxClients: number;
  /** Serve the web proxy used by the browser app at /web, and /web/fetch. */
  web: boolean;
  /**
   * The built desktop (apps/web/dist) to serve as well, so one process runs
   * everything; the relay's endpoints then move under /relay/.
   */
  appDir: string | null;
}

function parsePort(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function parseCount(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) throw new Error(`Invalid ${name}: ${value}`);
  return count;
}

function parseList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function parseBoolean(value: string | undefined): boolean {
  return value !== undefined && /^(1|true|yes|on)$/i.test(value.trim());
}

/** `name=ip[|ip…]` pairs separated by commas. */
function parseHosts(value: string | undefined): Record<string, string[]> {
  const hosts: Record<string, string[]> = {};
  for (const item of parseList(value)) {
    const [name, addresses] = item.split('=');
    if (!name || !addresses) throw new Error(`Invalid host override: ${item}`);
    const list = addresses.split('|').map((a) => a.trim());
    if (!list.every((a) => /^\d{1,3}(\.\d{1,3}){3}$/.test(a))) {
      throw new Error(`Host overrides need IPv4 addresses: ${item}`);
    }
    hosts[name.trim().toLowerCase()] = list;
  }
  return hosts;
}

function parseDnsUpstream(value: string | undefined): string {
  const upstream = value?.trim() ?? '';
  // The host's own DNS settings work on any network, VPNs included.
  if (upstream === '' || upstream === 'system') return 'system';
  const url = new URL(upstream);
  if (url.protocol !== 'udp:' && url.protocol !== 'https:') {
    throw new Error(`DNS upstream must be system, udp:// or https://: ${upstream}`);
  }
  return upstream;
}

function parseProxy(value: string | undefined): URL | null {
  if (!value?.trim()) return null;
  const url = new URL(value.trim());
  if (url.protocol !== 'http:') throw new Error(`Upstream proxy must be http://: ${value}`);
  return url;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RelayConfig {
  return {
    host: env.RELAY_HOST ?? '0.0.0.0',
    port: parsePort(env.RELAY_PORT ?? env.PORT, 8787),
    allowedOrigins: parseList(env.RELAY_ALLOWED_ORIGINS),
    dnsUpstream: parseDnsUpstream(env.RELAY_DNS_UPSTREAM),
    hosts: parseHosts(env.RELAY_HOSTS),
    allowPrivate: parseBoolean(env.RELAY_ALLOW_PRIVATE),
    blockedPorts: env.RELAY_BLOCKED_PORTS
      ? parseList(env.RELAY_BLOCKED_PORTS).map((p) => parsePort(p, 0))
      : [25],
    upstreamProxy: parseProxy(env.RELAY_UPSTREAM_PROXY),
    maxStreamsPerClient: parseCount('stream limit', env.RELAY_MAX_STREAMS, 128),
    maxClients: parseCount('client limit', env.RELAY_MAX_CLIENTS, 64),
    web: env.RELAY_WEB === undefined || env.RELAY_WEB === '' || parseBoolean(env.RELAY_WEB),
    appDir: env.RELAY_APP_DIR?.trim() ? resolve(env.RELAY_APP_DIR.trim()) : null,
  };
}
