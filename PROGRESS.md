# Progress

This file tracks the roadmap so work can resume cleanly across sessions.
Each stage ends with a tagged release on `main`.

## Stage 1 — Project setup and tooling (v0.1.0)

- [ ] Monorepo layout (web client, relay server, image tools)
- [ ] Strict TypeScript, ESLint and Prettier
- [ ] Vite + React web client skeleton
- [ ] Relay server skeleton
- [ ] Continuous integration
- [ ] Contributor documentation

## Stage 2 — Boot screen, Linux and Terminal (v0.2.0)

- [ ] Alpine disk image and snapshot build script
- [ ] v86 running in a worker with a guest agent
- [ ] Animated boot screen tied to real boot progress
- [ ] Lock / login screen
- [ ] Terminal app (xterm.js)
- [ ] Persistence of the VM state (IndexedDB / OPFS)

## Stage 3 — Window manager and dock (v0.3.0)

- [ ] Windows: drag, resize, traffic lights, full screen, snapping
- [ ] Dock: magnification, bounce, indicators, genie minimize
- [ ] Menu bar, control center, notification center
- [ ] Mission Control, multiple desktops, Launchpad
- [ ] Spotlight search, context menus, desktop icons

## Stage 4 — Finder and filesystem bridge (v0.4.0)

- [ ] Filesystem bridge to the Linux 9p root
- [ ] Finder with sidebar, list / grid views, previews, drag and drop

## Stage 5 — App Store and networking (v0.5.0)

- [ ] Wisp relay server with DNS-over-HTTPS
- [ ] App Store backed by apk with live progress

## Stage 6 — Applications (v0.6.0)

- [ ] Text / code editor (Monaco)
- [ ] Calculator, Preview, Notes, Music, Calendar
- [ ] Web browser, Activity Monitor
- [ ] System Settings

## Stage 7 — Polish (v0.7.0 → v1.0.0)

- [ ] Visual and animation polish
- [ ] Responsive layouts and touch
- [ ] Full end-to-end pass
