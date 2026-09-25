/** Command-line options of the release package's launcher (`node start.mjs`). */
import type { NetworkInterfaceInfo } from 'node:os';

export const DEFAULT_PORT = 4747;

export interface StartOptions {
  /** Null: DEFAULT_PORT, or the next free port after it. */
  port: number | null;
  /** Null: 127.0.0.1, so only this computer can connect. */
  host: string | null;
  open: boolean;
  verbose: boolean;
  help: boolean;
}

export const USAGE = `Usage: node start.mjs [options]

Starts Nimbus OS and opens it in your browser.

Options:
  --port <number>   Port to use (default ${DEFAULT_PORT}, or the next free one)
  --host <address>  Address to listen on (default 127.0.0.1, this computer only;
                    0.0.0.0 lets other devices on your network connect)
  --no-open         Don't open the browser
  --verbose         Log connections and network activity
  -h, --help        Show this help`;

export function parseArgs(args: string[]): StartOptions {
  const options: StartOptions = { port: null, host: null, open: true, verbose: false, help: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    const name = eq === -1 ? arg : arg.slice(0, eq);
    const inline = eq === -1 ? undefined : arg.slice(eq + 1);
    const value = (): string => {
      const next = inline ?? args[++i];
      if (next === undefined || next === '') throw new Error(`${name} needs a value`);
      return next;
    };
    switch (name) {
      case '--port': {
        const text = value();
        const port = Number(text);
        if (!/^\d+$/.test(text) || port < 1 || port > 65535)
          throw new Error(`Invalid port: ${text}`);
        options.port = port;
        break;
      }
      case '--host':
        options.host = value();
        break;
      case '--open':
        options.open = true;
        break;
      case '--no-open':
        options.open = false;
        break;
      case '--verbose':
        options.verbose = true;
        break;
      case '-h':
      case '--help':
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

/**
 * Addresses to show for a listening server, the one to open first. A
 * wildcard host lists this computer and its network addresses.
 */
export function displayUrls(
  host: string,
  port: number,
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]> = {},
): string[] {
  if (host === '0.0.0.0' || host === '::') {
    const lan = Object.values(interfaces)
      .flat()
      .filter((i): i is NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal)
      .map((i) => `http://${i.address}:${port}/`);
    return [`http://127.0.0.1:${port}/`, ...lan];
  }
  const shown = host === 'localhost' ? '127.0.0.1' : host;
  return [shown.includes(':') ? `http://[${shown}]:${port}/` : `http://${shown}:${port}/`];
}
