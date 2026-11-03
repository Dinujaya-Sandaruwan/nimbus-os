/**
 * Pages served inside the machine. The browser has no route to the guest's
 * network, so a service worker (public/guest-sw.js) catches requests for
 * /__guest/<port>/… and hands them here, and curl inside the guest makes them.
 * Requests and answers pass as files on the shared disk: over the agent's
 * console, a 200 KB answer took ten times as long.
 * Each frame on this path shares the desktop's origin, because a service worker
 * can't serve a sandboxed one; what runs there is the owner's own code.
 */
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { machine } from '@/system/vm/machine';

export const GUEST_PREFIX = '/__guest/';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Whether an address means the machine itself rather than the web. */
export function isGuestAddress(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/** Where a frame loads a guest address from. */
export function guestPath(address: string): string {
  const url = new URL(address);
  return `${GUEST_PREFIX}${url.port || '80'}${url.pathname}${url.search}${url.hash}`;
}

/** The address to show for a frame's location, or null when it isn't a guest page. */
export function guestAddress(path: string): string | null {
  const match = /^\/__guest\/(\d{1,5})(\/.*|[?#].*)?$/.exec(path);
  if (!match) return null;
  const rest = match[2] ?? '/';
  const host = match[1] === '80' ? 'localhost' : `localhost:${match[1] ?? ''}`;
  return `http://${host}${rest.startsWith('/') ? rest : `/${rest}`}`;
}

export interface GuestRequest {
  port: number;
  path: string;
  method: string;
  headers: [string, string][];
  /** Where curl writes the answer. */
  answerFile: string;
  /** Where curl reads what it sends, if it sends anything. */
  bodyFile?: string;
}

/** Headers the browser sets for itself, or that curl must answer for. */
const DROPPED_REQUEST =
  /^(accept-encoding|connection|content-length|cookie|expect|host|keep-alive|referer|te|transfer-encoding|upgrade|sec-.*)$/i;

const quote = (word: string) => `'${word.replaceAll("'", `'\\''`)}'`;

/** The command that makes a request and leaves the whole answer in a file. */
export function guestCommand(request: GuestRequest): string {
  const { port, path, method, headers, answerFile, bodyFile } = request;
  const jar = `/tmp/.nimbus-web-${port}`;
  const parts = ['curl', '-sS', '-i', '--max-time', '100', '-b', jar, '-c', jar];
  parts.push('-o', quote(answerFile));
  parts.push(...(method === 'HEAD' ? ['-I'] : ['-X', quote(method)]));
  for (const [name, value] of headers) {
    if (!DROPPED_REQUEST.test(name)) parts.push('-H', quote(`${name}: ${value}`));
  }
  parts.push('-H', "'Expect:'");
  if (bodyFile) parts.push('--data-binary', quote(`@${bodyFile}`));
  parts.push(quote(`http://localhost:${port}${path}`));
  return `${parts.join(' ')} </dev/null`;
}

export interface GuestResponse {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: ArrayBuffer;
}

/** Headers that were about the guest's connection, or that would stop the page showing. */
const DROPPED_RESPONSE =
  /^(connection|content-encoding|content-length|content-security-policy|keep-alive|set-cookie|transfer-encoding|x-frame-options)$/i;

function indexOfBlankLine(bytes: Uint8Array, from: number): number {
  for (let i = from; i + 3 < bytes.length; i++) {
    if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) {
      return i;
    }
  }
  return -1;
}

/** Redirects within the site have to stay under the frame's path. */
function localLocation(value: string, port: number): string {
  if (value.startsWith('/') && !value.startsWith('//')) return `${GUEST_PREFIX}${port}${value}`;
  return isGuestAddress(value) ? guestPath(value) : value;
}

/** Reads what `curl -i` printed. Null when there's no answer in it. */
export function parseGuestResponse(data: Uint8Array, port: number): GuestResponse | null {
  let start = 0;
  for (;;) {
    const end = indexOfBlankLine(data, start);
    if (end === -1) return null;
    const lines = new TextDecoder('latin1').decode(data.subarray(start, end)).split('\r\n');
    const status = /^HTTP\/[\d.]+ (\d{3}) ?(.*)$/.exec(lines[0] ?? '');
    if (!status) return null;
    start = end + 4;
    const code = Number(status[1]);
    // Interim answers ("100 Continue") come before the real one.
    if (code < 200) continue;
    const headers: [string, string][] = [];
    for (const line of lines.slice(1)) {
      const colon = line.indexOf(':');
      if (colon === -1) continue;
      const name = line.slice(0, colon).trim();
      const value = line.slice(colon + 1).trim();
      if (DROPPED_RESPONSE.test(name)) continue;
      headers.push([name, /^location$/i.test(name) ? localLocation(value, port) : value]);
    }
    const body = data.slice(start);
    return { status: code, statusText: status[2] ?? '', headers, body: body.buffer };
  }
}

/** The page shown when nothing answers on a port, saying what to do about it. */
export function nothingRunning(port: number): GuestResponse {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Nothing at localhost:${port}</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px;
  font: 14px/1.5 system-ui, sans-serif; max-width: 460px; margin-inline: auto; }
h1 { font-size: 18px; font-weight: 600; margin: 0 0 8px; }
p { margin: 0; opacity: .75; }
</style></head><body>
<h1>Nothing is running at localhost:${port}</h1>
<p>Start the project in Terminal or Code so that it listens on port ${port}, then reload this page.</p>
</body></html>`;
  return {
    status: 502,
    statusText: 'Bad Gateway',
    headers: [['content-type', 'text/html; charset=utf-8']],
    body: new TextEncoder().encode(html).buffer,
  };
}

interface FetchMessage extends Omit<GuestRequest, 'answerFile' | 'bodyFile'> {
  type: 'nimbus-guest-fetch';
  body: ArrayBuffer | null;
}

/** On the shared disk; /tmp is memory inside the guest, which the desktop can't read. */
const EXCHANGE_FOLDER = '/var/tmp';
let exchanges = 0;

async function answer(message: FetchMessage): Promise<GuestResponse> {
  const { port, path, method, headers, body } = message;
  const name = `${EXCHANGE_FOLDER}/.nimbus-web-${Date.now()}-${exchanges++}`;
  const answerFile = `${name}.answer`;
  const bodyFile = body?.byteLength ? `${name}.body` : undefined;
  try {
    if (bodyFile && body) await fs.write(bodyFile, new Uint8Array(body));
    await machine.agent.exec(
      guestCommand({
        port,
        path,
        method,
        headers,
        answerFile,
        ...(bodyFile ? { bodyFile } : {}),
      }),
      // As the person signed in, so that the files are theirs to read and remove.
      { user: useSessionStore.getState().user },
    );
    return parseGuestResponse(await fs.read(answerFile), port) ?? nothingRunning(port);
  } catch {
    // curl leaves no file when nothing is listening.
    return nothingRunning(port);
  } finally {
    void fs.remove(answerFile).catch(() => undefined);
    if (bodyFile) void fs.remove(bodyFile).catch(() => undefined);
  }
}

let ready: Promise<void> | null = null;

/** Starts serving guest pages; resolves once a frame can load them. */
export function prepareGuestWeb(): Promise<void> {
  ready ??= (async () => {
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    if (!workers) throw new Error('This browser can’t show pages from the machine.');
    workers.addEventListener('message', (event: MessageEvent<Partial<FetchMessage> | null>) => {
      const reply = event.ports[0];
      if (event.data?.type !== 'nimbus-guest-fetch' || !reply) return;
      void answer(event.data as FetchMessage).then((response) => {
        reply.postMessage(response, [response.body]);
      });
    });
    workers.startMessages();
    await workers.register('/guest-sw.js', { scope: '/' });
    await workers.ready;
  })();
  ready.catch(() => (ready = null));
  return ready;
}
