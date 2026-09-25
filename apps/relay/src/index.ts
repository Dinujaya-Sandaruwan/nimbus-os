#!/usr/bin/env node
import { loadConfig } from './config.js';
import { createRelayServer } from './server.js';

const log = (message: string) => console.log(`${new Date().toISOString()} ${message}`);

const config = loadConfig();
const relay = createRelayServer(config, { log });
const { host, port } = await relay.listen();
log(
  `nimbus-relay listening on http://${host}:${port} (Wisp at /wisp/, DNS at /dns-query${
    config.web ? ', web proxy at /web' : ''
  })`,
);
log(
  [
    `dns upstream ${config.dnsUpstream}`,
    config.upstreamProxy ? `via proxy ${config.upstreamProxy.host}` : 'direct connections',
    config.allowPrivate ? 'private addresses ALLOWED' : 'private addresses blocked',
    `blocked ports ${config.blockedPorts.join(', ') || 'none'}`,
    `${Object.keys(config.hosts).length} host override(s)`,
  ].join('; '),
);

function shutdown(signal: string): void {
  log(`received ${signal}, shutting down`);
  relay.close().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error);
      process.exit(1);
    },
  );
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
