export interface RelayConfig {
  /** Interface to bind the HTTP/WebSocket server to. */
  host: string;
  /** TCP port for the HTTP/WebSocket server. */
  port: number;
  /** Browser origins allowed to connect. An empty list allows any origin. */
  allowedOrigins: string[];
}

function parsePort(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function parseList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RelayConfig {
  return {
    host: env.RELAY_HOST ?? '0.0.0.0',
    port: parsePort(env.RELAY_PORT ?? env.PORT, 8787),
    allowedOrigins: parseList(env.RELAY_ALLOWED_ORIGINS),
  };
}
