#!/usr/bin/env node
import { loadConfig } from './config.js';
import { createRelayServer } from './server.js';

const config = loadConfig();
const relay = createRelayServer(config);
const { host, port } = await relay.listen();
console.log(`nimbus-relay listening on http://${host}:${port}`);

function shutdown(signal: string): void {
  console.log(`received ${signal}, shutting down`);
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
