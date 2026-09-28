# Nimbus relay

Gives the Nimbus virtual machine network access. The browser cannot open
raw TCP connections, so v86 tunnels each of the guest's TCP connections as
a [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) stream over one
WebSocket, and this relay opens the real connections. It also answers the
guest's DNS queries over HTTPS, and fetches pages for the Web app (most
sites refuse to be shown in a frame on another site).

| Endpoint          | Purpose                                           |
| ----------------- | ------------------------------------------------- |
| `GET /wisp/`      | WebSocket upgrade for Wisp clients                |
| `/dns-query`      | DNS over HTTPS (RFC 8484, `GET ?dns=` and `POST`) |
| `GET /healthz`    | `{ status, clients, streams }`                    |
| `/web?url=`       | Web pages for the browser app (`GET`, `POST`)     |
| `GET /web/token`  | A token for `/web`, for allowed origins           |
| `/web/fetch?url=` | Files for apps, as-is and readable by script      |

```sh
pnpm --filter @nimbus/relay dev     # watch mode on http://0.0.0.0:8787
pnpm --filter @nimbus/relay build && node apps/relay/dist/index.js
```

The web app expects the relay under `relay/` on its own origin. The Vite
dev and preview servers proxy `/relay` to `http://127.0.0.1:8787` (override
with `NIMBUS_RELAY_TARGET`). In production, route `/relay/` to the relay in
your reverse proxy (see the
[deployment guide](../../docs/deploy.md)), or build the web app with
`VITE_RELAY_URL=https://relay.example.com` to use a relay elsewhere.

With `RELAY_APP_DIR` pointing at the built desktop (`apps/web/dist`), the
relay serves the desktop as well and its own endpoints move under
`/relay/`, so one process runs everything. Release packages use this:
their `start.mjs` is `src/start/` bundled with the relay, and runs it on
127.0.0.1:4747 (or the next free port) and opens the browser.

## Configuration

All settings are environment variables.

| Variable                | Default   | Meaning                                                                  |
| ----------------------- | --------- | ------------------------------------------------------------------------ |
| `RELAY_HOST`            | `0.0.0.0` | Interface to listen on                                                   |
| `RELAY_PORT` / `PORT`   | `8787`    | Port to listen on                                                        |
| `RELAY_ALLOWED_ORIGINS` | _(any)_   | Comma-separated browser origins allowed to connect                       |
| `RELAY_DNS_UPSTREAM`    | `system`  | The host's DNS servers (then 1.1.1.1), `udp://host:port` or a DoH URL    |
| `RELAY_HOSTS`           | _(none)_  | Local names, e.g. `mirror.lan=192.168.1.10,repo.test=10.0.0.2\|10.0.0.3` |
| `RELAY_ALLOW_PRIVATE`   | `false`   | Allow private, loopback and link-local destinations                      |
| `RELAY_BLOCKED_PORTS`   | `25`      | Destination ports that are always refused                                |
| `RELAY_UPSTREAM_PROXY`  | _(none)_  | HTTP proxy (with `CONNECT`) to reach the internet through                |
| `RELAY_MAX_CLIENTS`     | `64`      | Simultaneous WebSocket clients                                           |
| `RELAY_MAX_STREAMS`     | `128`     | Open streams per client                                                  |
| `RELAY_WEB`             | `1`       | Serve the web proxy at `/web` and files at `/web/fetch` (`0`: off)       |
| `RELAY_APP_DIR`         | _(none)_  | Also serve the built desktop from this folder (see below)                |

## Security

A relay is an open door to the network it runs on, so by default it:

- refuses private, loopback, link-local, carrier-grade NAT, multicast and
  reserved addresses (including cloud metadata at `169.254.169.254`);
- refuses SMTP (port 25) so it cannot be used to send spam;
- caps clients and streams per client.

Set `RELAY_ALLOWED_ORIGINS` to your site's origin in production so other
sites cannot use your relay. Enable `RELAY_ALLOW_PRIVATE` only for local
development or a trusted network, for example to reach a package mirror.

When the relay must go through an HTTP proxy, it asks the proxy for a
tunnel by hostname rather than IP address: it remembers which name each
address it handed to the guest belongs to. For a DNS-over-HTTPS upstream
behind the same proxy, run Node with `NODE_USE_ENV_PROXY=1` and
`HTTPS_PROXY` set.

### The web proxy

`/web` fetches a page through the same connection rules as the guest (the
address policy, blocked ports and upstream proxy apply to every redirect)
and serves it for the Web app's frame:

- Every response carries `Content-Security-Policy: sandbox …`, so a page
  runs in an opaque origin even when opened directly. It can never read
  the relay's or the desktop's cookies or storage.
- Cookies are not forwarded in either direction, and neither are
  `Authorization` or `Referer` headers.
- HTML gets a `<base>` pointing back at the real site, so images, styles
  and scripts load from the site itself, plus a small script that reports
  the page to the Web app and routes links and forms back through it.
  Pages over 8 MB and form posts over 1 MB are refused.
- When `RELAY_ALLOWED_ORIGINS` is set, `/web` needs a short-lived token
  that only those origins can get from `/web/token`, so the relay does not
  become an open web proxy.

Sites that depend on their own origin (sign-ins, most web apps) do not
work this way. The Web app offers to open those in a new browser tab.

### Files for apps

`/web/fetch` fetches a file the same way (`GET` and `HEAD`, with `Range`)
and passes it through unchanged, with CORS headers for allowed origins, so
apps such as Podcasts can read feeds and download episodes from sites that
send no CORS headers of their own. It takes the same token as `/web`, still
serves everything sandboxed, reports the final address after redirects in
`X-Nimbus-Url`, and answers errors with `{ error, message }` JSON. Files
over 2 GB are refused.
