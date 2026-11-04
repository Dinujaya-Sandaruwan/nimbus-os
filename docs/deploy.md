# Deploying Pepol OS

A deployment has two parts:

1. **The web app**, static files built into `apps/web/dist` (including
   the Linux image under `images/`). Any static file server works.
2. **The relay** (`apps/relay`), a small Node.js service that gives the
   virtual machine network access and fetches pages for the Web app. It is
   optional: without it everything works except networking, App Center
   installs and most websites in Web.

The simplest setup serves both from one origin, with the relay under
`/relay/`. The web app looks there by default.

```
https://os.example.com/          → apps/web/dist (static files)
https://os.example.com/relay/    → relay on 127.0.0.1:8787 (HTTP + WebSocket)
```

## The simplest deployment: a release package

A release package (`pnpm package`, see the README) runs the desktop and
the relay in one process, with the caching and security headers described
below. Unzip it on the server and run it behind your HTTPS proxy:

```sh
RELAY_ALLOWED_ORIGINS=https://os.example.com node start.mjs --no-open
```

It listens on `127.0.0.1:4747` (`--port` changes that). Send all of
`https://os.example.com/` to it, WebSockets included: in Caddy,
`reverse_proxy 127.0.0.1:4747`; in nginx, a `location /` like the
`/relay/` one below, with `proxy_pass http://127.0.0.1:4747;`. The
systemd unit below works with `WorkingDirectory` set to the unzipped
folder and `ExecStart=/usr/bin/node start.mjs --no-open`.

The rest of this guide sets up the two parts separately.

## Build

On a Linux machine with the requirements from the README:

```sh
pnpm install --frozen-lockfile
sudo pnpm image:build            # Linux kernel, root filesystem and boot snapshot
pnpm image:projects              # optional: the Development Tools projects
pnpm build                       # apps/web/dist and apps/relay/dist
```

`pnpm build` copies the image from `apps/web/public/images` into the web
build, so build the image first. To use a relay on another origin, build
with `VITE_RELAY_URL=https://relay.example.com pnpm build`, or with
`VITE_RELAY_URL=off` for an offline build without networking.

## The projects pack

`pnpm image:projects` packs the folders listed in
`tools/image/projects.config.json` into `apps/web/public/images/projects`.
Machines add them to `~/Development Tools` when they next start. Contents
are fetched only when a file is first read, and files already in a machine
are never replaced.

**Everything in `apps/web/public/images` goes out with `pnpm build`, so a
public deploy publishes the pack to anyone who asks for it.** Before
deploying, decide whether you want that:

```sh
node tools/image/scripts/pack-projects.mjs --dry-run --list=/tmp/pack.txt
```

`/tmp/pack.txt` lists every file that would go in, and
`tools/image/projects-report.txt` lists everything left out or changed. The
pack leaves out browser profiles, credential files, databases, logs, dumps
and archives, and removes credentials it recognises from source files. These
rules go by names and patterns, so they can miss things: read both lists. A
secret that was ever published must be changed where it's used. Projects listed under
`withHistory` carry their `.git`, unless a scan of every commit finds a
credential or a data file in it; the report names those. `demoPasswords` lists
passwords of demo logins that projects document, which stay as they are, and
`sampleData` names invented files that the data filter would otherwise drop;
they are still scanned for credentials. To deploy
without the pack, delete `apps/web/public/images/projects` before building.

**For a public server, leave the password protected projects out.** A lock only
stops people in the desktop, and the server hands their files to anyone who asks:

```sh
rm -rf apps/web/public/images/projects
node tools/image/scripts/pack-projects.mjs --without-locked
```

`lockedProjects` in the config names them, and a test keeps it the same as the
desktop's own list. The option refuses a folder that still holds an older pack,
because those files would stay on the server.

The pack is currently about 5.1 GB raw (3.2 GB compressed on disk) in about
65,000 files. Most of that is `React/Caissa` (3.3 GB raw, mostly PNGs) and
`Python/akshi-robot-main`.

Projects carry no `node_modules`, and their databases and archives stay
behind, so a project may need `npm install` or a migration before it runs.
Installing every project's dependencies into the pack isn't realistic: it
would add millions of files, and native modules would have to be built for
32-bit Linux. Install on first open, one project at a time, if this is needed.

## Filling the file manager

The desktop's folders stay empty until packs are placed beside a build. A built desktop has
none, whatever is on the machine that built it. `pnpm image:ship` places them, after the
build, from packs you have made (`pnpm image:books`, `image:music`, `image:videos`):

```sh
pnpm --filter @pepol/web build
pnpm image:ship --to=apps/web/dist          # books, music and films
pnpm image:ship --to=apps/web/dist --packs=books,music,videos,documents
```

`pnpm package --with-media` does the same for the release folder, and `--no-zip` stops at
that folder, since the films make a zip of several gigabytes. Machines add what's new when
they next start, and Pictures stays empty.

**Anyone who can reach the server can download every file in a pack.** The packs are
copyrighted books, films and songs, and sharing those publicly is the owner's
responsibility, so keep such a deployment private: a home network, a VPN or a login in front
of the whole site. With Caddy, that is a `basic_auth` block in the site. Packs are never
committed, and the build refuses to run if one is in `public/images`.

Budget for the room and the traffic: the films are about 6.8 GB and each viewer streams
them from your server. The server must answer range requests, which `start.mjs`, Caddy and
nginx all do, or films can't seek.

## The books pack

`pnpm image:books --from=<folder>` packs a folder of EPUB and PDF books into
`apps/web/.books-pack`, and machines add them to `~/Books` when they next
start. Files already in a machine are never replaced.

These are the owner's copyrighted purchases and downloads. That is why the pack doesn't
live in `apps/web/public/images`: it is git-ignored, the development and preview servers
serve it at `/images/books/`, and `pnpm build` leaves it out and stops with an error if it
finds `public/images/books`. A deployment without it has an empty `~/Books`, with no
errors. To ship it, see [Filling the file manager](#filling-the-file-manager).

`tools/image/books-report.txt`, also git-ignored, lists each book included, what
was renamed, and what was skipped and why. Exact copies, PDFs under 10 pages and
unreadable files are left out; locked (DRM) EPUBs are flagged. Pass `--dry-run`
to get the report without writing a pack.

## Password-protected folders

Files asks for a password before opening the folders listed in
`apps/web/src/system/locks/folders.ts`. Set it in `apps/web/.env.local`, which git
ignores (`.env.example` shows the name), and restart the server:

```sh
PEPOL_LOCKED_FOLDERS_PASSWORD=your-password
```

The page only ever gets a salted PBKDF2 hash. With no password set, the folders stay
shut. In the machine they belong to root, so the Terminal and other apps can't open
them either, until they're unlocked.

**This keeps people at the desktop out. It isn't encryption.** Anyone with `sudo` in
the Terminal can get in. The hash is in the page, so a weak password can be guessed
offline. The files themselves are in the image and pack files on the server, where
anyone who can reach the server can fetch them. Leave private work out of any pack
you deploy publicly, rather than relying on this lock.

## The documents pack (local only)

`pnpm image:documents` packs the owner's folders, named in
`tools/image/scripts/documents.mjs`, into `apps/web/.documents-pack`, and machines
add them to `~/Documents` when they next start. Files already in a machine are
never replaced, and the source folders are only ever read. Single files go in
`tools/image/documents-files.txt`, git-ignored, one path per line.

**Documents stay on this machine unless you name them.** They hold agreements, coursework
and private notes. Like the books, the pack is git-ignored, the development and preview
servers serve it at `/images/documents/`, and `pnpm build` leaves it out. `pnpm image:ship`
adds it only when `--packs=` names it. Never put it on a public server. A locked folder hides these files from people using the desktop,
but the pack's files are not encrypted: anyone who can reach the server can fetch them.

`tools/image/documents-report.txt`, also git-ignored, lists what stayed behind:
credentials such as `.env` files, installed dependencies, version history and files
over 100 MB. Pass `--dry-run` to get the report without writing a pack.

## The films pack

`pnpm image:videos --from=<folder>` packs a folder of films into
`apps/web/.videos-pack`, and machines add them to `~/Videos` when they next start,
with posters, seek-bar pictures, chapters and any subtitles. Files already in a machine
are never replaced, and the source folder is only ever read.

Like the books, the pack is copyrighted and git-ignored, the development and preview servers
serve it at `/images/videos/`, and `pnpm build` leaves it out and stops with an error if it
finds `public/images/videos`. To ship it, see
[Filling the file manager](#filling-the-file-manager).

A film is cloned into the pack under its hash and stays as it is. The server answers
range requests, and the machine reads it in 4 MiB pieces, so it never sits in memory. The
browser plays what it can: Chrome handles H.264 and, with hardware support, HEVC, in MP4
and Matroska. It can't play AC3 or DTS sound, so convert those first and put the result
in `.videos-pack/work/` under the film's title:

```sh
ffmpeg -i film.mkv -map 0:v -map 0:a:0 -c:v copy -c:a aac -b:a 384k "work/Title (2015).mkv"
```

`work/` also holds `<Title>.en.srt` and `<Title>.si.srt`, which land in
`~/Videos/Subtitles`. `ocr-subtitles.mjs` reads picture subtitles from a film (macOS),
`transcribe-subtitles.py` makes them from the sound with Whisper and
`translate-subtitles.py` turns English into Sinhala with NLLB, all on this computer.
A machine translation is rough; subtitles a person made are better when you have them.

## The music pack

`pnpm image:music` packs every song in `apps/web/.music-pack/work/` and in each
`--from=<folder>`, however deep, and machines add them to `~/Music` when they next start.
The option can be repeated, the source folders are only ever read, and files already in a
machine are never replaced. A song saved twice is kept once, and a download site's name is
taken off the front of a file's name. Like the films, songs are cloned under their hash and
streamed, so a two-hour mix never sits in memory. The pack is git-ignored and copyrighted;
to ship it, see [Filling the file manager](#filling-the-file-manager).

## Run the relay

Run it from the repository checkout (it needs its `node_modules`):

```sh
RELAY_HOST=127.0.0.1 \
RELAY_PORT=8787 \
RELAY_ALLOWED_ORIGINS=https://os.example.com \
node apps/relay/dist/index.js
```

Always set `RELAY_ALLOWED_ORIGINS` in production. It stops other sites
from using your relay's network access, and it makes the Web app's page
proxy require short-lived tokens that only your origin can get. All
settings are listed in [apps/relay/README.md](../apps/relay/README.md).

A systemd unit, for example `/etc/systemd/system/pepol-relay.service`:

```ini
[Unit]
Description=Pepol OS network relay
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/srv/pepol
ExecStart=/usr/bin/node apps/relay/dist/index.js
Environment=RELAY_HOST=127.0.0.1
Environment=RELAY_PORT=8787
Environment=RELAY_ALLOWED_ORIGINS=https://os.example.com
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

The relay makes outgoing connections on behalf of every visitor. It
refuses private and local addresses by default; keep it that way unless
the host's network is meant to be reachable (a package mirror on the LAN,
say).

## Serve the web app

### Caddy

```caddy
os.example.com {
	root * /srv/pepol/apps/web/dist
	encode zstd gzip

	handle_path /relay/* {
		reverse_proxy 127.0.0.1:8787
	}

	handle {
		header /assets/* Cache-Control "public, max-age=31536000, immutable"
		header /images/rootfs/* Cache-Control "public, max-age=31536000, immutable"
		@image {
			path /images/*
			not path /images/rootfs/*
		}
		header @image Cache-Control "no-cache"
		@page path / /index.html
		header @page Cache-Control "no-cache"
		@desktop not path /assets/*
		header @desktop Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob: data: https:; worker-src 'self' blob:; frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com; object-src 'none'; base-uri 'self'; form-action 'self'"
		file_server
	}
}
```

Caddy passes WebSocket upgrades through `reverse_proxy` on its own, and
`handle_path` removes the `/relay` prefix before forwarding.

Do not add a single-page-app fallback that answers unknown paths with
`index.html`. The desktop has no client-side routes, and a missing image
file must be a 404: the emulator would otherwise read the HTML page as
file contents.

### nginx

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl http2;
    server_name os.example.com;
    # ssl_certificate …; ssl_certificate_key …;

    root /srv/pepol/apps/web/dist;
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    location /relay/ {
        proxy_pass http://127.0.0.1:8787/;   # the trailing slash strips /relay
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_read_timeout 1h;               # long-lived Wisp connections
        proxy_buffering off;
        client_max_body_size 2m;             # form posts through the Web app
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location /images/rootfs/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location /images/ {
        add_header Cache-Control "no-cache";
    }

    location / {
        add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob: data: https:; worker-src 'self' blob:; frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com; object-src 'none'; base-uri 'self'; form-action 'self'" always;
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ =404;
    }
}
```

## Caching

| Path                                              | Changes                           | Cache                   |
| ------------------------------------------------- | --------------------------------- | ----------------------- |
| `/assets/*`                                       | never (file names contain a hash) | one year, `immutable`   |
| `/images/rootfs/*`                                | never (named by content)          | one year, `immutable`   |
| `/images/projects/*.bin.zst`                      | never (named by content)          | one year, `immutable`   |
| `/images/{books,music,videos,documents}/<hash>.*` | never (named by content)          | one year, `immutable`   |
| `/images/*` other                                 | with every image build            | `no-cache` (revalidate) |
| `/index.html`                                     | with every web build              | `no-cache`              |

Visitors keep their own machine in the browser (OPFS or IndexedDB), and a
saved machine keeps running the system it started with after you deploy
a new image. It still reads files it has not changed from
`/images/rootfs/`, by content hash. So **deploy new images additively**:
copy the new build over the old one without deleting files in
`images/rootfs/` (for example `rsync` without `--delete`). Old and new
files never clash because they are named by content. Visitors get the new
system with System Settings → General → Reset Pepol, or automatically
when the emulator settings in `manifest.json` (memory size, kernel command
line) change.

## Content Security Policy

The policy in the examples above is the one the project is tested with.
Each part is needed:

- `'wasm-unsafe-eval'`: the x86 emulator is WebAssembly.
- `style-src 'unsafe-inline'`: the code editor and the terminal add
  `<style>` elements at run time.
- `img-src https: http:`: site icons on the Web app's start page and in
  tabs.
- `media-src blob:` and `frame-src blob:`: Music plays songs, and Web
  shows local HTML files, from blob URLs.
- `connect-src blob:`: minimizing a window and exporting a PDF read the
  pictures in the page this way. Without it those pictures come out blank.
- `frame-src 'self'`: web pages come from the relay under `/relay/web`.
  With the relay on another origin, add that origin to `frame-src` and
  `connect-src` (as `https://relay.example.com` and
  `wss://relay.example.com`).
- `script-src https://www.youtube.com` and `frame-src
https://www.youtube-nocookie.com https://www.youtube.com`: Music plays
  My Playlist through YouTube's official player. Leave them out and only
  those streamed songs stop working; thumbnails are covered by `img-src`.

Music also looks up missing covers on MusicBrainz, the Cover Art Archive and
iTunes. With `connect-src 'self'` those requests go through the relay. To send
them directly, add `https://musicbrainz.org https://coverartarchive.org
https://archive.org https://*.archive.org https://itunes.apple.com` to
`connect-src`.

Pages from the internet shown in the Web app always run in a sandboxed,
opaque origin: the relay sends them with `Content-Security-Policy: sandbox`,
and the app's frames are sandboxed too. They cannot reach the desktop's
storage.

Pages served from inside the machine are different. `http://localhost:<port>`
in the Web app is carried by the service worker `guest-sw.js` under
`/__guest/<port>/`, on the desktop's own origin, so that projects behave as
they do on a real machine. Such a page can reach the desktop's storage, so run
only code you trust inside the machine. `guest-sw.js` has to be served from
the site root, with no long-lived cache, or it can't control `/__guest/`.

## HTTPS

Serve the site over HTTPS. Browsers only allow OPFS, which the desktop
uses to save the machine, in secure contexts (`localhost` counts as one).

## Checking a deployment

- `https://os.example.com/relay/healthz` answers
  `{"status":"ok",…}`.
- In the desktop, the menu bar's network icon shows the connection, and
  `wget -qO- https://example.org` works in Terminal.
- Web's start page does not show the "network relay isn't available"
  notice.
