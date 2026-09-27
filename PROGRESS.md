# Progress

This file tracks the roadmap so work can resume cleanly across sessions.
Each stage ends with a tagged release on `main`.

Built-in apps use original names: Files (file manager), Launcher (app
grid), Overview (window overview), Search (system search), App Center
(package store), Viewer (images and PDFs), Web (browser), System Monitor.

## Notes for the next session

- Build the Linux image with `sudo pnpm image:build` before `pnpm dev`.
- Development helpers: `#icons` and `#genie` pages; `window.__nimbus`
  exposes the machine, file system, settings, window and overview stores
  in dev builds.
- `pnpm dev` starts the web app and the relay. Without internet access,
  test App Center with the signed test repository (see
  tools/image/README.md); the guest must reach it by the host's network
  address, not 127.0.0.1.
- Web pages load through the relay's `/web` proxy. Pages only reachable on
  the host's network need `RELAY_ALLOW_PRIVATE=1` in development.
- Music can render sample songs when ~/Music is empty (File → Create
  Sample Songs), which is handy for testing playback.

## Stage 1 — Project setup and tooling (v0.1.0)

- [x] Monorepo layout (web client, relay server, image tools)
- [x] Strict TypeScript, ESLint and Prettier
- [x] Vite + React web client skeleton
- [x] Relay server skeleton
- [x] Continuous integration
- [x] Contributor documentation

## Stage 2 — Boot screen, Linux and Terminal (v0.2.0)

- [x] Alpine disk image and snapshot build script
- [x] v86 running in a worker with a guest agent
- [x] Animated boot screen tied to real boot progress
- [x] Lock / login screen
- [x] Terminal app (xterm.js)
- [x] Persistence of the VM state (IndexedDB / OPFS)

## Stage 3 — Window manager and dock (v0.3.0)

- [x] Windows: drag, resize, traffic lights, full screen, snapping
- [x] Dock: magnification, bounce, indicators, genie minimize, context menus
- [x] Menu bar, control center, notification center
- [x] Overview (Mission Control-style), multiple desktops, Launcher
- [x] Search (Spotlight-style), context menus, keyboard shortcuts

## Stage 4 — Finder and filesystem bridge (v0.4.0)

- [x] Filesystem bridge to the Linux 9p root
- [x] Files app (Finder-style) with sidebar, list / grid views, previews, drag and drop
- [x] Desktop icons for ~/Desktop
- [x] File results in Search

## Stage 5 — App Store and networking (v0.5.0)

- [x] Wisp relay server with DNS-over-HTTPS
- [x] Guest networking through the relay, status in the menu bar
- [x] App Store (App Center) backed by apk with live progress
- [x] Signed offline test repository for package installs

## Stage 6 — Applications (v0.6.0)

- [x] Editor (Monaco) with Open and Save panels and unsaved-change guards
- [x] Calculator, Viewer (images and PDF), Notes (Markdown)
- [x] Music (library from ~/Music, tags, artwork, sample songs, Now Playing)
- [x] Calendar (iCalendar files in ~/Calendar, day/week/month, repeats)
- [x] Web browser with the relay's sandboxed web proxy, history, bookmarks
- [x] System Monitor with live processes, CPU, memory and disk
- [x] System Settings (general, appearance, wallpaper, dock, sound,
      notifications, network, users, keyboard shortcuts)
- [x] Deployment guide with a tested Content Security Policy

## Stage 7 — Polish (v0.7.0 → v1.0.0)

- [x] Release package that runs with one command (`node start.mjs`),
      with the desktop, Linux image and relay served from one port
- [x] Display app: X11 desktop (Xorg on bochs-drm, JWM) drawn by the
      worker into an OffscreenCanvas, with an absolute pointer through the
      kernel's vmmouse driver, the host cursor, resizing to the window
      and a shared clipboard
- [ ] Display: seamless mode, with each X window in its own Nimbus window
- [x] Studio, a layered image editor: layers, masks and styles, 25
      tools with an options bar, adjustments and adjustment layers, 34
      filters, and the Navigator, Histogram, Color, Swatches, Properties,
      Layers and History panels

- [ ] Visual and animation polish
- [x] Confirmation dialogs for destructive actions (Empty Trash, Delete
      Immediately)
- [ ] Split the main bundle below 500 kB and fix the Vitest config
      import warning
- [ ] Event reminders from Calendar as notifications
- [ ] First-run onboarding
- [ ] Responsive layouts and touch (including dragging desktop icons and
      files by touch)
- [ ] Full end-to-end pass
