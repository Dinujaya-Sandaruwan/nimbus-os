// Lets the Web app show pages served inside the machine. A browser can't reach
// the guest's network, so requests for /__guest/<port>/... are answered by the
// desktop page, which asks the guest for them (system/network/guest-web.ts).
// Pages that believe they're at the root of their site (`/app.js`) are caught
// too. Every other request is left alone.
const PREFIX = '/__guest/';
const NO_BODY = new Set([101, 204, 205, 304]);
const ANSWER_LIMIT = 120_000;

/** Which page came from which port; forgotten when the browser stops this worker. */
const guestClients = new Map();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

function portOf(pathname) {
  const match = /^\/__guest\/(\d{1,5})(?:\/|$)/.exec(pathname);
  return match ? match[1] : null;
}

function portOfSender(event) {
  const known = guestClients.get(event.clientId);
  if (known) return known;
  const referrer = event.request.referrer;
  if (!referrer) return null;
  const from = new URL(referrer);
  return from.origin === self.location.origin ? portOf(from.pathname) : null;
}

async function desktop() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return windows.find(
    (client) => client.frameType === 'top-level' && !portOf(new URL(client.url).pathname),
  );
}

function failure(status, title) {
  const page = `<!doctype html><meta charset="utf-8"><title>${title}</title><p>${title}</p>`;
  return new Response(page, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

async function serve(request, port, path) {
  const client = await desktop();
  if (!client) return failure(503, 'The desktop that runs this machine is closed.');
  const body =
    request.method === 'GET' || request.method === 'HEAD' ? null : await request.arrayBuffer();
  const channel = new MessageChannel();
  const answered = new Promise((resolve) => {
    channel.port1.onmessage = (event) => resolve(event.data);
    setTimeout(() => resolve(null), ANSWER_LIMIT);
  });
  client.postMessage(
    {
      type: 'nimbus-guest-fetch',
      port: Number(port),
      path,
      method: request.method,
      headers: [...request.headers],
      body,
    },
    [channel.port2],
  );
  const answer = await answered;
  if (!answer) return failure(504, 'The machine took too long to answer.');
  return new Response(NO_BODY.has(answer.status) ? null : answer.body, {
    status: answer.status,
    statusText: answer.statusText,
    headers: answer.headers,
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const ownOrigin = url.origin === self.location.origin;
  const addressed = ownOrigin ? portOf(url.pathname) : null;
  if (addressed) {
    if (event.resultingClientId) guestClients.set(event.resultingClientId, addressed);
    const rest = url.pathname.slice(PREFIX.length + addressed.length) || '/';
    event.respondWith(serve(request, addressed, rest + url.search));
    return;
  }
  const sender = portOfSender(event);
  if (!sender) return;
  const path = url.pathname + url.search;
  if (ownOrigin) {
    event.respondWith(
      request.mode === 'navigate'
        ? Response.redirect(`${PREFIX}${sender}${path}`, 302)
        : serve(request, sender, path),
    );
  } else if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    event.respondWith(serve(request, url.port || '80', path));
  }
});
