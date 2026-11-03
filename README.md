# Pepol OS

ලංකාවෙන් ලෝකයටම පැපොල්

Pepol is a browser-based desktop operating system. It pairs a modern,
glass-styled desktop shell written in React with a real Alpine Linux system
running inside the [v86](https://github.com/copy/v86) WebAssembly x86
emulator. Files you see in the desktop are files on the Linux filesystem,
the Terminal is a real shell, and the App Store installs real Alpine
packages with `apk`.

> Status: in active development. See [PROGRESS.md](./PROGRESS.md) for the
> roadmap and [CHANGELOG.md](./CHANGELOG.md) for released versions.

## How it works

```
┌──────────────── browser tab ────────────────┐
│ React desktop shell (UI thread)             │
│   │  typed RPC (postMessage)                │
│ Web Worker ── v86 emulator ── Alpine Linux  │
│   │ serial port ⇄ nimbus-agent (PTYs, exec) │
│   │ 9p filesystem ⇄ Finder                  │
│   │ virtio-net ⇄ Wisp relay (WebSocket) ────┼──► internet
│ OPFS / IndexedDB: saved machine + settings  │
└─────────────────────────────────────────────┘
```

- The emulator runs in a **Web Worker** so the desktop stays at 60 fps.
- **nimbus-agent**, a small C program inside Linux, provides terminals,
  command execution and system statistics over a serial port.
- **Display** shows the emulated VGA screen, where Linux runs an X11
  desktop. The worker draws it into an OffscreenCanvas and passes on the
  keyboard, an absolute pointer and the clipboard.
- The root filesystem is served over **9p**; the desktop reads and writes
  the same files Linux sees.
- The first boot restores a **snapshot** taken at build time, so Linux is
  ready in about two seconds. Afterwards the complete machine (memory and
  changed files) is **saved to OPFS/IndexedDB** and resumed on the next
  visit.

## Run it

Download a release package (`pepol-os-<version>.zip`), unzip it, and in
the unzipped folder run:

```sh
node start.mjs
```

That is all: Pepol opens in your browser at http://127.0.0.1:4747. The
package contains the built desktop, the Linux image and the network relay,
so the only requirement is Node.js 20 or newer. `node start.mjs --help`
lists the options.

To make a package from the source, run `pnpm package` (after building an
image, below). It writes `release/pepol-os-<version>.zip`.

## Getting started with the source

Requirements: Node.js ≥ 22.15 and pnpm 10. Building the Linux image also
needs an **x86-64 Linux** machine with root access, `gcc` with 32-bit
support (`gcc-multilib`), `make`, `flex`, `bison`, `bc`, `libelf-dev`,
`curl` and `git`.

```sh
pnpm install
sudo pnpm image:build   # kernel, Alpine rootfs, guest agent, boot snapshot
pnpm dev                # http://localhost:5173
```

The image build takes about five minutes the first time (mostly the
kernel). `sudo pnpm image:build --skip-kernel` reuses the kernel. See
[tools/image/README.md](./tools/image/README.md) for details.

The image is a build output, so it is not in the repository or in source
archives; without it the desktop stops at “Pepol couldn’t start” with a
message that the image is missing. The build runs 32-bit x86 programs in a
chroot. On macOS (Apple Silicon too) or Windows, `pnpm image:build:docker`
runs the same build in a privileged linux/amd64 container (Docker Desktop,
OrbStack or Podman; no sudo needed). Otherwise build it in an x86-64 Linux
virtual machine or WSL 2, or copy a prebuilt image (the contents of
`apps/web/public/images/` from another checkout) into
`apps/web/public/images/`. Then run `pnpm dev` as usual. To just use
Pepol, a release package is simpler (see “Run it” above).

`pnpm dev` also starts the network relay on port 8787, which the dev
server proxies under `/relay/`; the virtual machine gets internet access
through it. See [apps/relay/README.md](./apps/relay/README.md).

## Deployment

A release package can run on a server as it is (`node start.mjs --host
0.0.0.0 --no-open` behind an HTTPS proxy). Or build with `pnpm build`,
serve `apps/web/dist` as static files, and run the relay behind the same
origin under `/relay/`. The [deployment guide](./docs/deploy.md) covers
both, with Caddy and nginx configurations, a systemd unit, caching rules
and a tested Content Security Policy.

## Repository layout

| Path            | Contents                                                 |
| --------------- | -------------------------------------------------------- |
| `apps/web`      | Desktop shell and apps (React, TypeScript, Vite)         |
| `apps/relay`    | Node.js Wisp relay giving the virtual machine network    |
| `tools/image`   | Kernel config, rootfs overlay, guest agent, build script |
| `tools/release` | Builds the one-command release package                   |
| `docs`          | Deployment guide                                         |

## Development

```sh
pnpm lint         # ESLint with type-aware rules
pnpm typecheck    # strict TypeScript
pnpm test         # Vitest
pnpm format       # Prettier
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for branch and commit conventions.

## License

[MIT](./LICENSE). Third-party components keep their own licenses: v86
(BSD-2-Clause), Alpine Linux packages (various), the Linux kernel (GPL-2.0).
