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

- [ ] Text / code editor (Monaco)
- [ ] Calculator, Preview, Notes, Music, Calendar
- [ ] Web browser, Activity Monitor
- [ ] System Settings

## Stage 7 — Polish (v0.7.0 → v1.0.0)

- [ ] Visual and animation polish
- [ ] Confirmation dialogs for destructive actions (Empty Trash, Delete
      Immediately)
- [ ] Responsive layouts and touch (including dragging desktop icons and
      files by touch)
- [ ] Full end-to-end pass
