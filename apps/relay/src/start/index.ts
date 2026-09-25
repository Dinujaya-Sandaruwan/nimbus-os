/**
 * The launcher in release packages. `node start.mjs` serves the desktop and
 * the network relay on one port, then opens the browser; nothing needs to
 * be installed or built first.
 */
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadConfig } from '../config.js';
import { createRelayServer, type RelayServer } from '../server.js';

import { openBrowser } from './browser.js';
import { DEFAULT_PORT, displayUrls, parseArgs, USAGE, type StartOptions } from './options.js';

// Replaced with the release version when the package is built.
declare const __NIMBUS_VERSION__: string | undefined;
const VERSION = typeof __NIMBUS_VERSION__ === 'string' ? __NIMBUS_VERSION__ : 'development';
const MIN_NODE = 20;
const PORT_ATTEMPTS = 20;

function fail(message: string): never {
  console.error(`\n  ${message.replace(/\n/g, '\n  ')}\n`);
  process.exit(1);
}

async function listen(
  options: StartOptions,
  appDir: string,
): Promise<{ relay: RelayServer; port: number; host: string }> {
  const host = options.host ?? process.env.RELAY_HOST ?? '127.0.0.1';
  const first = options.port ?? (Number(process.env.RELAY_PORT) || DEFAULT_PORT);
  const log = options.verbose ? (message: string) => console.log(`  ${message}`) : undefined;
  // An explicit port is used or refused; the default moves on when busy.
  const attempts = options.port === null ? PORT_ATTEMPTS : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const port = first + attempt;
    const relay = createRelayServer(
      loadConfig({
        ...process.env,
        RELAY_HOST: host,
        RELAY_PORT: String(port),
        RELAY_APP_DIR: appDir,
      }),
      log ? { log } : {},
    );
    try {
      await relay.listen();
      return { relay, port, host };
    } catch (error) {
      await relay.close().catch(() => undefined);
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EADDRINUSE') fail(`Nimbus couldn't start: ${(error as Error).message}`);
      if (attempts === 1) fail(`Port ${port} is already in use. Choose another one with --port.`);
    }
  }
  return fail(
    `Ports ${first} to ${first + attempts - 1} are all in use. Choose a free one with --port.`,
  );
}

async function main(): Promise<void> {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < MIN_NODE) {
    fail(
      `Nimbus needs Node.js ${MIN_NODE} or newer, and this is ${process.version}.\n` +
        'Download the current version from https://nodejs.org and run this again.',
    );
  }

  let options: StartOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    return fail(`${(error as Error).message}\n\n${USAGE}`);
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const appDir = process.env.NIMBUS_APP_DIR ?? join(dirname(fileURLToPath(import.meta.url)), 'web');
  if (
    !existsSync(join(appDir, 'index.html')) ||
    !existsSync(join(appDir, 'images', 'manifest.json'))
  ) {
    fail(
      `The desktop's files are missing (looked in ${appDir}).\n` +
        'Unzip the whole package and run start.mjs from inside it.',
    );
  }

  const { relay, port, host } = await listen(options, appDir);
  const first = options.port ?? (Number(process.env.RELAY_PORT) || DEFAULT_PORT);
  const urls = displayUrls(host, port, networkInterfaces());
  const [url = `http://127.0.0.1:${port}/`, ...others] = urls;

  console.log(`\n  Nimbus OS ${VERSION} is running.\n`);
  console.log(`  ➜  ${url}`);
  for (const other of others) console.log(`  ➜  ${other}  (other devices on your network)`);
  if (port !== first) console.log(`\n  Port ${first} was busy, so Nimbus is using ${port}.`);
  if (others.length) {
    console.log('\n  Anyone on your network can use this Nimbus and its internet connection.');
  }
  console.log('\n  Your Linux machine is saved in the browser. Press Ctrl+C to stop.\n');

  if (options.open && !process.env.CI) openBrowser(url);

  let stopping = false;
  const stop = () => {
    // A second Ctrl+C quits at once.
    if (stopping) process.exit(0);
    stopping = true;
    console.log('  Stopping…');
    setTimeout(() => process.exit(0), 1500).unref();
    relay.server.closeAllConnections();
    void relay.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

void main();
