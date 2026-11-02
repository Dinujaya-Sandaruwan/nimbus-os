# Work Tree

## 2026-11-02 - Montage: proved end to end, and what that broke (branch feat/video-editor)

- **Built:** real Info and Media Browser panels, clip gain drawn in the waveform, a Ripple Delete gap notice, and fixes for what the audit found: export starting before a destination was chosen, shortcuts dead after a dialog, edit tools moving clips, false scene cuts on fades, Track Matte Key going black with its matte hidden, and doubled Edit and Help menu entries.
- **Key files:** `apps/web/src/apps/montage/FEATURES.md` (what was proven and how, what is unproven), `shared/render/layers.ts`, `shared/media/scenes.ts`, `features/timeline/gestures.ts`.
- **Decisions:** the work area export range was ticked but never built, so it is cut; in/out and custom ranges do its job. Effects and transitions were checked for rendering without error, not each judged by eye or ear.
- **Measured:** footage generated in the browser, edited with real mouse and keyboard, exported and read back with Mediabunny: frame colours within 1 level of expected. Playback held 59 fps with a worst gap of 37 ms; scrubbing took 28 to 68 ms a frame.
- **Unproven:** voice-over needs a microphone, and export's download to the host computer was not exercised.

## 2026-11-02 - Studio: fast on big canvases, PSD, start page, rulers (branch feat/video-editor)

- **Built:** undo that stores only changed tiles, faster brush and blur on 12 megapixels, rulers and guides, a start page with templates, Place Image, PSD open and export, spinners on long operations, apply and cancel buttons for Free Transform.
- **Key files:** `apps/web/src/apps/studio/io/psd.ts`, `engine/filters/blur.ts`, `commands/busy.ts`, `FEATURES.md` (what works, what was cut, what is unverified).
- **Decisions:** `.ora` stays the native format, since it keeps type, shapes and masks editable. PSD export bakes type, shapes and styles into pixels. Channels, paths, smart objects, actions and brush presets are cut.
- **Measured:** a 200 px brush on 4000x3000 takes about 9 ms a move and holds 60 frames a second, undo about 20 ms. Saving `.ora` with 4 layers took about 8 s, under a spinner.

## 2026-10-02 - Sheets: number formats module complete (branch feat/sheets)

- **Module:** Complete number-formatting engine for Sheets, handling Excel's complex format codes, date/time serialization (including 1900 leap-year bug), typed input parsing, and the General format's column-width narrowing.
- **Coverage:** Colours, conditions, fractions, scientific notation, Accounting fill, elapsed time, built-in formats by category (Format Cells dialog), Home tab Number group (decimal +/- buttons). Typed entries (`12%`, `$1,200`, `3/4/2026`, `1:30 PM`) read and interpret as Excel does.
- **Key files:** `apps/web/src/apps/sheets/shared/format/` (23 files: format codes, tokens, dates, decimals, palettes, catalog, General format, typed parsing with 549 tests all passing).
- **Commits:** 8 commits from date serialization (`daade5c`) through typed input reading (`c7b2b17`). Type-checked and rebased.

## 2026-10-02 - Sheets: planning and foundation (branch feat/sheets)

- **What:** Sheets is an Excel clone built on 8 phases of planned features, starting with grid UI, formula engine, and file formats. First wave commits: cell value type with Excel's error codes (#DIV/0!, #N/A, #SPILL!, etc.), spreadsheet file recognition in Files (`.xlsx`, `.xlsm`, `.xltx`, `.ods`, `.tsv` alongside `.csv`), and the Sheets app icon (green workbook with rising chart).
- **Parallel build:** Three agents started working in parallel on separate branches: (1) Shared Office UI kit (moves Writer's ribbon, dialogs, colour pickers into reusable location), (2) Workbook model and formula engine (Excel formula parsing, sparse grid, smart recalc, spill, circular reference detection, row/column insertion), (3) Number format engine (Excel format codes like `#,##0.00` and `d-mmm-yy`, typed input parsing like `12%`, `$1,200`, `3/4/2026`).
- **Key files touched:** `apps/web/src/apps/sheets/shared/model/values.ts` (CellValue with CellError, cell error interning), `apps/web/src/icons/apps/SheetsIcon.tsx`, `system/fs/types.ts` (spreadsheet MIME types and extensions), `FEATURES.md` (feature roadmap in 8 phases).
- **Commits:** `54278a2` (FEATURES.md), `e786ae8`/`7fa7c0e` (lint boundaries), `6b4d0f3` (cell values + tests), `e7a40c2` (Files spreadsheet support), `aeb5f02` (Sheets icon). Parallel agents spawned with custom briefs and test-first discipline.

## 2026-10-02 - Crash protection: error boundary and loading spinner

- **Problem:** When an app crashed with an uncaught error, the entire desktop went black instead of containing the error, making recovery impossible without a page reload.
- **Solution:** Added per-window error boundary that catches crashes and displays a crash screen in the affected window, keeping the rest of the desktop responsive. Also added a loading spinner (via `Suspense`) that appears in a window while its app component is loading.
- **Impact:** Improves desktop resilience and UX—users can see what went wrong, close the crashed window, and continue working. Loading state is now visible while apps initialize.
- **Key files:** `apps/web/src/shell/window/` (WindowErrorBoundary for crash catching, Suspense fallback for loader), changelog updated with both crash-safety and case-insensitive disk fixes.

## 2026-10-02 - Fix case-insensitive disk import bugs in Writer and Montage

- **Problem:** On macOS and Windows case-insensitive filesystems, imports like `import { TabsDialog } from './TabsDialog'` picked up `tabsDialog.ts` instead of `TabsDialog.tsx`. This broke Writer's Tabs dialog and Montage's audio mixer faders (both rendered as undefined, causing the app to crash).
- **Solution:** Renamed the model files (`tabsDialog.ts` → `tabsModel.ts`, `audioPan.ts` → `audioPanModel.ts`) to eliminate case-only conflicts with component files. Updated all 7 import paths across Writer and Montage.
- **Impact:** Writer and Montage now open and render correctly on macOS and Windows; fixes a critical usability blocker for desktop users.
- **Key files:** `apps/web/src/apps/writer/features/paragraph/{tabsDialog.ts → tabsModel.ts}`, `apps/web/src/apps/montage/features/audio-mixer/{audioPan.ts → audioPanModel.ts}`, and 5 import updates in DialogHost, Workspace, and panel files.

## 2026-10-02 - Saano: a friendly gamer who plays your games (branch feat/saano)

- **The app:** Saano is in the Launcher. Opening him brings a fat, bearded cartoon gamer to the right edge of the desktop; his poses were drawn with the Antigravity CLI, inspired by the user's friend Bruno but deliberately not him. A picker window asks which of the ten games to play. The game opens in its own window beside him and a bot plays it until game over while he jokes in comic speech bubbles, then he asks for another. Clicking him gets a remark; a small button sends him home and leaves the game open.
- **Pilot engine:** `games/engine/pilot.ts` + `bot.ts` let a computer drive a game window through its own `Input` (keys and pointer). `defineBot`, `Keys` and `Stamina` (slips grow with tiredness, roughly 95% skill) are shared by all bots. Piloted games don't pause when their window loses focus, don't record high scores, and don't unlock Cloud Hopper worlds.
- **Ten bots:** each game has `bot.ts` + `bot.test.ts` (a seeded headless game that must reach game over in a human-like time). Model getters went in separate Refactor commits. Bots report `slip`, `close-call`, `big-play`, `thinking` and `guess` for Saano to react to.
- **Saano layout:** `apps/saano/shared` (store, poses, layout, icon), `features/stage` (figure + typewriter bubble), `features/picker`, `features/director` (visit flow, lines, voice, placement, lazy bot loading), `app/` (SaanoApp window; SaanoLayer mounted in `shell/desktop/Desktop.tsx`).
- **Known limits:** Space Pinball games last about 80 s because the table drains fast (the right outlane has no guide); Cloud Hopper is nearly always won. Branch not pushed or merged.

## 2026-10-02 - Language Server Protocol (LSP) integration for Code workbench

- **Built-in language servers:** Created `apps/web/src/apps/code/workbench/languages/` module with support for Python (pylsp), C/C++ (clangd), Go (gopls), Rust (rust-analyzer), Lua, and TOML (taplo) with IntelliSense, completions, hovers, problems, and go-to-definition.
- **Extension registration:** Language server extension registers as a built-in VS Code extension in the browser workbench, declaratively configuring languages and settings. Per-language toggle via `nimbus.languageServers.{id}` settings.
- **LSP transport:** Process streams adapt the Linux machine's process stdin/stdout to VS Code's JSON-RPC transport (`processTransports`, `transport.ts`). Processes are tracked and killed on page unload.
- **Installation workflow:** When a file opens for an unsupported language, the user is prompted to install the server's dependencies (Alpine packages). Installation runs via a terminal task with `sudo apk add`, allowing password prompts. The extension optionally silences future prompts if the user declines.
- **Key files:** `apps/web/src/apps/code/workbench/languages/extension.ts` (main extension and `LanguageServers` class), `servers.ts` (server registry with 6 language servers), `transport.ts` (LSP/process bridge). Integrated into `start.ts` during workbench startup.

## 2026-09-28 - Dev server network accessibility and project structure

- **Network dev server:** Fixed `apps/web/vite.config.ts` by adding `host: true` to both `server` and `preview` configs, enabling access from other devices on the LAN (e.g., `http://192.168.1.9:5173`).
- **Code architecture:** Added `eslint-plugin-boundaries` configuration for enforcing modular architecture boundaries in the `intro` package (shared ← features ← app model), preventing cross-feature imports.
- **Language server registration:** Integrated language server extension registration into the Code app startup (`apps/web/src/apps/code/workbench/start.ts`).
- **Workspace expansion:** Added `intro` package to pnpm workspace, installing dependencies for eslint architecture checking.

## 2026-09-25 - Display app and guest-host integration layer

- **Display app (browser side):** New React app (`apps/web/src/apps/display/`) with clipboard bidirectional sync (copy/paste via Ctrl/Cmd+V), screen scaling, and keyboard input handling. Includes clipboard, keymap, session, and screen modules with full test coverage.
- **Pointer and graphics (guest side):** Kernel vmmouse driver now handles absolute pointer tracking under v86 via new patch in `tools/image/kernel/patches/vmmouse-v86.patch`. X11 server no longer draws cursor (using host cursor instead).
- **Clipboard (guest side):** New `nimbus-display` command-line tool with `get|set` operations using xclip. Text selection in xterm auto-copies to clipboard; Ctrl+Shift+C/V and Cmd+C/V work for copy/paste.
- **Native styling:** JWM window manager and xterm configured with Nimbus dark theme colors, rounded corners. Desktop display locked at 1:1 pixel ratio with smooth window resize tracking. Build kernel patches support via `build-kernel.sh`, adding xclip to packages.

## 2026-09-26 - Display and saved-machine fixes

- **Saves wait for 9p requests:** v86's 9p device keeps an in-flight request only in a promise, so a save taken mid-request restored a machine whose process hung in D state (seen as a frozen JWM). `apps/web/src/system/vm/worker/virtio-9p.ts` makes saves wait until the virtqueue has no unanswered request (15 s cap). Requests already lost in a restored state are measured at `emulator-loaded` and excluded, or such machines could never save again. Replaying the lost request was tried and rejected: the guest may have freed its buffers.
- **Desktop recovery:** `nimbus-display` wraps xrandr in `timeout 10`, and `start` stops a dead or hung X/session first (TERM, then KILL after 5 s; 9p waits only end on SIGKILL).
- **Keyboard bursts:** each scancode is 3 evdev events and the kernel keeps 64 per reader, so >~10 keys at once overflowed and X (libevdev resync after SYN_DROPPED) dropped them all. `worker/display.ts` sends 8 scancodes per 10 ms.
- **Modifiers:** `syncModifiers` in `apps/display/keymap.ts` presses/releases Shift/Ctrl/Alt to match each key event's flags (automation and focus changes skip the modifier's own events).
- **1:1 in small windows:** the screen minimum is now the card's 320x200 (was 640x480, larger than the window minimum).

## 2026-09-26 - Linux apps as native Nimbus windows (branch feat/linux-apps)

- **Display app retired:** replaced by per-window Linux apps. X runs on one hidden screen the size of the page (CSS px, 1:1), so page coordinates are X coordinates; `nimbus-wm` (`tools/image/wm/`) mirrors Nimbus window geometry, stacking, focus and visibility into X and reports windows over a line protocol (`system/linux/protocol.ts`), attached via `nimbus-wm attach` (socket `/tmp/.nimbus-wm`, outlives page reloads).
- **Worker surfaces:** one OffscreenCanvas per X window/popup, cropping the framebuffer at the X geometry; frozen while hidden so minimise/genie keep the picture.
- **Catalog (`system/linux/catalog.ts`):** desktop entries from `/usr/share/applications`, `/usr/local/share/applications`, `~/.local/share/applications`; icons from themes (hicolor first) and pixmaps, XPM decoded. Rescans on fs events. App ids `linux:<desktop-id>`; unknown window classes get unlisted `linux:wm:<instance>` apps (Dock only).
- **Session (`system/linux/session.ts`, `sync.ts`, `programs.ts`):** starts X on first launch, matches windows to apps (WM class → id/program → latest launch within 30 s; dialogs inherit parent's app), opens Nimbus windows (title bar 38 px when decorated, `titlebar: 'none'` otherwise), closes via WM_DELETE with a 5 s close guard, `kill` when force-closed. Terminal=true entries open in Terminal. Hides X windows 700 ms after minimise.
- **UI (`apps/linux/`):** `LinuxApp` (surface, DOM→X placement via MutationObserver on the frame style, keyboard/clipboard, absolute pointer, CSS cursors from X cursor names, program-initiated moves via `startDrag`), `LinuxLayer` (popups at `--z-popover`, click-outside dismissal by clicking X root at (0,0) — never under a Linux window since the menubar is there, screen resize on viewport change). Registration is synchronous from the Linux store so apps exist before their windows open.
- **Pending:** image rebuild for the nimbus-wm `synced` event, live Chrome test, CHANGELOG/PROGRESS docs, merge with `--no-ff`.

### 2026-09-26 - X programs from the Terminal, and apps without desktop entries

- `xeyes` in the Terminal failed with "Can't open display": DISPLAY was unset in login shells and X only started on a Launcher launch.
- X now starts 3 s after the desktop appears (`LinuxLayer`, START_DELAY). Once connected, the web app writes `/etc/profile.d/nimbus-x.sh` (DISPLAY=:0, XENVIRONMENT) through the agent. Done web-side on purpose: existing machines resume their saved filesystem, so image changes only arrive after a reset.
- Classic X programs with no .desktop file (xeyes, xclock, xcalc, …) are listed while installed: `system/linux/known-programs.ts`. The catalog also rescans when /usr/bin or /usr/local/bin changes.
- Commits f6a9125, 47b7113.
- Machines created from the JWM-era image (before nimbus-wm) failed with "The window manager did not start." `startX` now checks for /usr/local/bin/nimbus-wm and reports the "older system, reset in Settings" message instead (fix(linux) commit after 47b7113).

### 2026-09-26 - Help for commands from other systems

- User asked that Debian/Arch/etc. commands say they don't work and give the right command, without naming Alpine and without running anything. The old `overlay/usr/local/bin/apt` (named Alpine, exec'd apk) is gone.
- `overlay/usr/local/libexec/nimbus/command-help NAME ARGS…` dispatches to sourced parts in `overlay/usr/local/lib/nimbus/command-help/`: `packages.sh` (apt family, dpkg, dnf/yum/rpm, pacman/yay/paru/pamac, zypper, emerge, xbps, nix, snap, flatpak, brew, pkg, choco/winget/scoop → apk), `services.sh` (systemctl/service/rc-*/update-rc.d/chkconfig/sv/journalctl/shutdown → run the daemon directly; per-service start/stop for sshd, nginx, httpd, dockerd, crond, mariadb, postgres, redis, dbus…), `system.sh` (useradd→adduser, sudo/admin group→wheel, timedatectl, hostnamectl, locale-gen, nmcli, ss→netstat, grub tools, Windows cls/dir/ipconfig/taskkill…, pbcopy→xclip). Unhandled → `missing()`: package from `package-names` or the index table.
- Wiring: `/etc/profile.d/nimbus-commands.sh` defines ash's `command_not_found_handle` (gets only the name, status forced to 127) plus aliases for commands whose arguments matter — interactive shells only, so install scripts' `command -v apt-get` still fails. sudo.c execs command-help on ENOENT for names without '/'. command-help defers to a real binary of the same name if one gets installed (apt, rpm, nix, flatpak exist as apk packages).
- Data: `build-rootfs.sh` `index_lists` writes `/usr/local/share/nimbus/packages` (all names) and `commands` ("cmd pkg", one provider: pkg==cmd, else shortest, -compat/-bdr/mbedtls last, ties to newest). `package-names` is hand-kept; every target was checked against the 3.22 x86 index (no chromium, VS Code or openjdk>8 on x86). Package-name → command-table fallback was dropped (`hello` → mbedtls-utils).
- Tested with ash in alpine:3.22 linux/386, incl. sudo built from sudo.c. Commits a5b696a, 41df7af, 5d19f4d. Existing machines need Reset Nimbus to get it.

## 2026-09-27 - Studio: panels and tool options bar (branch feat/studio)

- **Studio** (`apps/web/src/apps/studio/`) is a Photoshop-style editor: `engine/` (pixels, blend, layers, masks, effects, adjustments, filters, history, ORA), `tools/`, `commands/` (menus, shortcuts), `state/` (zustand store, tool settings, swatches, fonts), `ui/` (Workspace, Toolbox, Viewport, dialogs, panels, options).
- **Panel dock** (`ui/panels/PanelDock.tsx`): Navigator + Histogram (folded), Color + Swatches, Properties, Layers + History. Each panel has its own CSS module; shared chrome stays in `Panels.module.css`. Context menus go through `panel-menu.ts`.
- **Swatches/recent colours** persist in IndexedDB (`state/swatches.ts`, key `nimbus.studio.swatches`); the colour picker records recent colours too.
- **Properties** edits adjustment, fill, type and mask layers in place (amended history steps, see `properties-actions.ts`).
- **Options bar** (`ui/options/`): `OptionsBar` under the title bar, `ToolOptions` dispatches per tool, `PaintOptions` for painting tools. Numbers scrub by dragging their label (2 px per step, Shift ×10) and show 0–1 settings as percentages. Type options also restyle the active type layer. Reset restores `defaultSettings()` for the tool's key (`option-keys.ts`). Crop shows commit/cancel while a crop box exists.
- Verified in Chrome at localhost:5173. Checks: `check.sh` (eslint, tsc -b, prettier, studio vitest; 351 tests).
- CHANGELOG and PROGRESS describe Studio (commit 7724a0d).

## 2026-09-27 - App Center: 331 installable desktop and terminal apps (branch feat/app-center-apps)

- User asked for 200+ installable apps (fun and useful, many categories), one commit per app. Result: 331 per-app commits (510d74a … cf7b209), 381 catalog entries in 12 categories.
- Catalog split per category under `apps/web/src/apps/appcenter/catalog/` (`categories.ts`, one file per category, `featured.ts`, `index.ts`, `types.ts`). `catalog.test.ts` checks ids are unique, packages valid, categories known, featured entries exist (281b978).
- Discover shows a Featured Apps row of desktop apps (505a1f1). `useOpenAction.ts` opens installed desktop apps from their card (OPEN) as `linux:<desktop id>` windows; apkindex keeps an `apps` field for desktop entries.
- Not on x86 3.22: p7zip, openssh-client, maxima (entries left out/unavailable). All package names were checked against the 3.22 x86 index.
- **OpenGL finding:** xorg-server depends on mesa-gl/egl/gbm, so Mesa (+llvm20-libs) is always there, but `mesa-dri-gallium` (swrast_dri.so, 0.1 MB) wasn't — X logged "GLX: could not load software renderer" and GL/Clutter apps (gnome-2048) crashed. Fixes: `addSoftwareGl()` after every non-refresh apk job (313728b); `refreshGl()` restarts X before a launch if the driver exists but Xorg.log shows the GLX failure and no Linux windows are open (8de5999); image package list includes it (af6d1d7, needs an image rebuild). Verified: 2048 opens after X restart ("Initialized DRISWRAST GL provider"), ~25 s to open.
- Browser-test traps: resuming an old saved machine once oopsed nimbus-agent (kernel WARN in fault.c) — `machine.clearSavedState()` + reload cold-boots. The lock screen's shut-down button sits where the dock's App Center icon is while the lock screen fades out; wait for a clean desktop screenshot before clicking.
- CHANGELOG (3c1a8a2). Pending: merge with `--no-ff`.

## 2026-09-27 - App Center: stop an app's download (branch feat/app-center-apps)

- Installs now run in two phases (`system/packages/index.ts`): `downloadPackages` works out
  what `apk add --simulate` would install, fetches it with `apk fetch` into a stage dir, and
  renames each file to apk's cache name (`name-ver.<hex of first 4 bytes of the index C: checksum>.apk`)
  in /var/cache/apk, listing them in `.nimbus-staged`. `installDownloaded` then runs
  `apk --cache-dir /var/cache/apk add` and deletes the staged files (and all cached .apk
  plus `installed` when /etc/apk/cache doesn't exist).
- Why: killing `apk add` mid-commit leaves extracted files no package owns, and apk has no
  separate download phase. `apk cache download` was unusable (it fetches installed packages too).
- Only the download phase can be stopped (the job's AbortController kills the process group via
  the agent). The store's `phase` field ('download' | 'install') gates `cancel`. Queued jobs of
  any kind can be cancelled.
- UI: `StopRing` in appcenter/components.tsx is a progress ring with a stop square, disabled
  while stopping or installing. Progress is 0-80% download, 80-100% install.
- Verified in an alpine:3.22 x86 container and live (GIMP stopped mid-download leaves nothing behind;
  XCalc installs normally).

## 2026-09-27 - Shared game engine and Snake game

- **Game engine (`apps/web/src/apps/games/engine/`):** Shared render loop, input handling, and canvas setup. Input tracks keyboard and mouse (buttons), scaled to game coordinates. GameCanvas wraps OffscreenCanvas and requestAnimationFrame with pixel-perfect rendering at configurable scale.
- **Snake game:** Navigate a snake on a tiled grid to collect apples and golden apples. Glides between cells with speed increasing as it grows. Supports solid walls or wrap-around edges, each with separate high scores. Built with the shared engine in `apps/web/src/apps/games/snake/`.
- **Launcher folders:** Games folder groups game apps (`feat/launcher` branch). Folders size like icons and blur behind open windows. Icon selection and folder interaction refined.
- **Game input fixes:** Overlay buttons now accept Enter and Space keys; mouse button tracking records which button (left/right) was pressed for game interactions like mine flagging.
- **Key files:** `GameCanvas.tsx`, `input.ts`, `SnakeApp.tsx`, `SnakeIcon.tsx`, `model.ts` (snake game logic with maze generation and scoring). Commits: 3012509 (engine), 2a34a95 (Snake), 77a804f (mouse buttons).

## 2026-09-27 - Nine more games: 10 in the Games folder (branch feat/app-center-apps)

- Games, each in `apps/web/src/apps/games/<id>/`, registered in `games/manifests.ts` (every entry gets
  `group: 'Games'`): minesweeper, blockdrop, asteroids ("Space Rocks"), solitaire, brickbreaker,
  invaders, mazechase ("Maze Muncher"), pinball ("Space Pinball"), platformer ("Cloud Hopper").
  Ids are generic; display names avoid trademarks (Tetris, Pac-Man, Space Invaders, Asteroids,
  Mario). Brick Breaker's name is close to BlackBerry's "BrickBreaker", so rename it if that matters.
- All are built on the shared engine (CanvasGame + GameCanvas, Signals, useGameMenu, useAutoPause,
  store `record` for high scores, `usePref` for options) with synthesised sfx.
- Turn-based games (Minesweeper, Solitaire) pass their own `Input` subclass via `input=` so
  clicks are handled as they happen: GameCanvas's `input.endStep()` would drop presses made
  while the loop is stopped.
- Space Rocks, Space Pinball and Cloud Hopper step physics at 1/120 s. Space Pinball's physics
  were tuned in a headless sim (resting grip, flipper-pivot notch, orbit-exit deflector).
- Engine fix (0800812): `GameCanvas` fit now measures `stage.clientWidth/Height`, not
  `getBoundingClientRect()`. The rect included the window's open-animation transform and
  ResizeObserver doesn't fire on transform changes, so canvases stayed small (Cloud Hopper
  at 1x). `pixelated` snaps to whole numbers only when that keeps >80% of the fitted size.
  `Slash` is now captured (pinball's right flipper).
- Engine ideas not done: an input event callback for turn-based games; FloatingText.update
  allocates via `filter` each step; `Input.held/pressed` rest args allocate; Layer caching
  at 1x.
- Commits: e5e77a7..6462202 (seven games), 0800812 (engine fit), 5990f71 (pinball), 48d0084
  (platformer).

## 2026-09-27 - Games folder tile icon centering

- **Centered folder icons:** Fixed Games folder tile to center its icon grid within the available space, ensuring consistent visual alignment with other folder tiles in the Launcher.
- **Key files:** `apps/web/src/apps/launcher/components/FolderTile.tsx`.
- **Commit:** `dcd4f3a`.

## 2026-09-27 - Game windows use standard system title bars

- **Window chrome:** Removed `transparentTitleBar: true` from all 10 games in `apps/games/manifests.ts` to use Nimbus's standard title bar with red/yellow/green buttons. Each game window is 10 px taller to offset the title bar, keeping the play area constant.
- **Layout cleanup:** Removed the empty `GameLayout` strip that was reserved for window buttons and the score-bar drag handler from `GameLayout.tsx`. The system title bar now handles window dragging.
- **Result:** Clean visual separation between game title (red/yellow/green buttons + name) and the score bar below, matching all other apps. Title bar drag and double-click maximize work out of the box.
- **Key files:** `apps/games/manifests.ts`, `GameLayout.tsx`.
- **Commit:** `d18248c`.

## 2026-09-27 - Three.js intro room (`intro/`)

- **What:** New `@nimbus/intro` package (Vite + TS + three). A night-time programmer's room facing a wall: cork board with the "Heavy site ahead" notice (links to the lightweight developer portfolio), a gaming PC on the desk, and a hand-drawn pencil arrow + "Click here to turn on the computer" pointing at the power button. Pressing it spins up fans/RGB, beeps, flies the camera into the black monitor, fades the page to black and dispatches `nimbus:boot` (then `location.assign(config.osUrl)` if set).
- **Structure:** `src/shared` (render stage, quality tiers, layout, textures, tweens, picker, dom), `src/features/{room,notice,computer,camera,hint,controls,loader,fallback}`, `src/app` (intro orchestration). eslint-plugin-boundaries enforces shared/feature/app imports for `intro/src/**`.
- **Framing:** `shared/layout.ts` `HERO_POINTS` lists the notice board and PC corners; `camera/rig.ts` `fitHeroes` binary-searches the closest camera that keeps them all in frame, widening FOV (45→72) on tall screens. Portrait phones get a small but complete view.
- **Rework after feedback:** Removed the window/moonlight/skyline (read as noise) for a plain smooth plaster wall; enlarged the notice paper (0.58×0.757 m); fairy-light point lights moved off the wall (no hotspot); new `room/lighting.ts` (cool key directional, hemisphere, under-shelf LED over the PC); framed synthwave poster (`room/poster.ts`); PC keeps a 14% standby RGB glow so it reads while off; chair moved out of frame; monitor gloss fades out during the fly-in so the screen ends pitch black.
- **Perf:** static shadow maps (render once), quality tiers (pixel ratio, MSAA, shadow sizes), frame governor lowers pixel ratio under load, render loop stops at hand-off.
- **Dev:** `window.__intro` (DEV only) exposes stage/rig/tweens/computer/notice/room for driving the scene from the console.
- **Not committed yet.**

## 2026-09-27 - Code workbench shell task support

- **Shell tasks in browser:** New `apps/web/src/apps/code/workbench/tasks.ts` registers support for shell and process tasks by calling `ITaskService.registerSupportedExecutions()`, enabling VS Code in the browser to recognize and run tasks from `tasks.json`.
- **Integration:** `start.ts` imports and calls `supportShellTasks()` during workbench initialization (line 78, awaited in `Promise.all`).
- **Key difference:** Desktop VS Code's extension host provides this support; the browser lacks it, so `tasks.ts` registers it directly, allowing tasks to run in the machine's shell via the integrated terminal.
- **Files changed:** `tasks.ts` (new), `start.ts` (import + call).

## 2026-09-27 - Extension terminals and intro linting boundaries

- **VS Code extension terminals:** New `extensionTerminals` plugin in `apps/web/vite.config.ts` patches `extHostTerminalService.js` to set `this._hasRemoteAuthority = true`, enabling VS Code extensions (like the Terminal extension) to open terminals. Plugin applied across dev build, SSR/rolldown build, and worker bundle.
- **Intro architectural boundaries:** Added `eslint-plugin-boundaries` configuration to `eslint.config.js` enforcing three-tier architecture: shared (utilities) → features (isolated modules) → app (orchestration). No cross-feature imports allowed. Dependencies: `eslint-plugin-boundaries@^7.2.0` and `eslint-import-resolver-typescript@^4.4.5`.
- **Intro workspace setup:** Added `intro` package to `pnpm-workspace.yaml` alongside apps, packages, and tools.
- **Files changed:** `apps/web/vite.config.ts`, `eslint.config.js`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.

## 2026-09-28 - Drop host folders into Files and the desktop, and plan Montage video editor

- **Folder drops:** Folders dragged from the host computer now copy in full with all contents (previously only flat files worked). `system/fs/dnd.ts` `hostEntries()` grabs `webkitGetAsEntry()` during the drop event; `dropInto` in `system/fs/operations.ts` recursively walks and imports with `fs.mkdir`/`fs.write`. Covers Files and desktop icons; Music takes audio files only. Four micro-commits (d50202c–bcbe1f6): import, bugfix to keep folders as folders, changelog, and agent-guide documenting micro-commit conventions.
- **Montage video editor plan:** Created `apps/web/src/apps/montage/FEATURES.md` (137 lines) mapping Adobe Premiere Pro's features onto Montage in eleven build phases: Foundation, Project panel, Timeline, Playback, Editing tools, Effects, Audio, Graphics, Colour, Export, and Polish. Media uses WebCodecs through Mediabunny for decode/encode, with ranged reads from the Linux filesystem. Out of scope: model-based AI, Dynamic Link, Team Projects, VR/360, HDR.
- **Phase 1 begins:** Mediabunny dependency, app registration, media filesystem reading, project model with undo, workspace layout (Project, Source, Program, Timeline, Effects panels).
- **Background agents running:** Collecting Mediabunny API and mapping Nimbus app conventions (registry, windows, menus, file dialogs, Studio patterns) for implementation.

## 2026-09-28 - Montage Phase 2: Project panel and media import

- **Link Media relinking:** When a missing clip's media file is not found at its original path, searches the same folder as the replacement file for other missing media from the same folder (commit `be24ffb`).
- **Subclips and sequences from clips:** Made Subclip action (creates a clip with in/out points), New Sequence From Clip (creates a sequence containing the clip), and still-image duration configuration (commit `df689ca`).
- **Dialogs framework:** Added shared dialog frame and dialog-field store integration for reusable dialog UI (commits `218f902`, `b0d448a`).
- **Project panel and menus:** File › Project Settings for default still and transition durations; Project panel shows items with offline media and Link Media action; item menu entries for Link Media (offline only), Make Subclip, and New Sequence From Clip (commit `c6f31c9`).
- **Status:** Five micro-commits (be24ffb–c6f31c9); all checks pass (tsc, eslint, 61 Montage tests). Browser testing of Link Media and the item menu completed end-to-end; Make Subclip creation and New Sequence From Clip pending verification.

## 2026-09-28 - Podcasts app: browse, follow, play and download

- **Discovery & subscriptions:** Apple's top charts by genre, search, and RSS feed support (feed://, itpc://, podcast:// protocols). OPML import/export for subscription portability. Sidebar lists followed shows with new episode counts, collapsing to tabs in narrow windows.
- **Player & library:** Episodes resume mid-stream through Up Next queue (reorderable). Chapters and transcripts display when available. Speed control (0.5×–3×), skip back/forward, sleep timer, volume control. Home page shows Continue Listening, New Episodes, and Subscriptions; separate Saved, History, and Settings pages.
- **Downloads & offline:** Episodes save to `~/Podcasts/<Show>/` for offline playback. Downloads page shows in-progress transfers; option to remove played episodes. Standalone sidebar counter; menu bar and keyboard support (Space to play, ⌥←/⌥→ skip, ⌘[ back, ⌥1–8 sections).
- **Fixes:** Explore aborted-signal issue (concurrent requests), Downloads page visibility, speed display before episode load, Show in Files folder creation.
- **Commits:** 6 commits (request fix, refactor, pages/player, views, Launcher, changelog); 13 test files, 94 tests passing. In Launcher and Search with custom icon. Built on feat/podcasts branch in separate worktree.

## 2026-09-28 - Merge Podcasts into video-editor and start relay

- **Branch integration:** Merged `feat/podcasts` into `feat/video-editor`, bringing Podcasts app alongside video-editor features (merge commit `138bc92`). Registry conflict resolved cleanly.
- **Relay infrastructure:** Started relay on port 8787 in watch mode from main checkout to support Podcasts feed fetching and episode networking. Relay runs as background task for development at `localhost:5173`.
- **Testing:** Type-check passed for merged code; Podcasts and networking tests pass. One pre-existing type error in Montage's `lookup.ts` (unused `project` variable) unaffected by merge.
- **Integration ready:** `feat/video-editor` now carries both features; merging into `main` later brings Podcasts alongside video editing capabilities.

## 2026-09-28 - Repair Writer worktree git links

- **Problem:** Repo was copied from macOS; Writer worktree's git metadata still held `/Users/dinujaya_s/...` paths, making git unable to access the worktree.
- **Solution:** Ran `git worktree repair .claude/worktrees/writer` to rewrite broken path links. No files or commits touched—only git worktree metadata fixed.
- **Result:** Writer worktree now accessible at `.claude/worktrees/writer` on branch `feat/writer` (537 commits ahead of `main`). Latest work is on lists: bullets, numbers, levels with Tab/Enter, and indent buttons.
- **Podcasts worktree:** Still has broken Mac paths but is already merged into `feat/video-editor`, so can be repaired or pruned as needed.

## 2026-09-28 - Network access for dev server

- **LAN dev server:** Added `host: true` to `server` and `preview` settings in `apps/web/vite.config.ts`, enabling `pnpm dev` to accept connections from other computers on the local network instead of localhost only.
- **Access:** The app is now accessible from other machines using the Network address printed by Vite (e.g. `http://192.168.1.9:5173`).
- **Firewall note:** Port 5173 may need to be opened (e.g. `sudo ufw allow 5173/tcp` on Ubuntu).
- **Storage limitation:** Browsers treat non-localhost `http://` as insecure, so private storage for VM state doesn't persist on other computers; the app handles this gracefully. HTTPS dev server is an option if persistence is needed.
- **File:** `apps/web/vite.config.ts` (lines 72–80).

## 2026-09-29 - Montage: Captions (timeline, editing, import/export)

- **Timeline model & UI:** Caption tracks sit above video tracks; captions can be added at the playhead, dragged, trimmed by edge, locked/hidden/renamed, and cleared. Program monitor shows the active caption track with wrapped text and styling.
- **Text panel:** Lists captions with in/out timecodes. Users edit text in place (each typing burst is one History step) and configure track styling: font, size, colour, alignment, position, margin, and background.
- **File I/O:** File › Import Captions reads `.srt` and `.vtt`; File › Export › Captions writes the active track as `.srt` or `.vtt`. Sequence › Captions menu adds/creates tracks and shows/hides them.
- **Export burn-in:** Export Media has a Burn In Captions switch to render captions into the video.
- **Commits:** Seven micro-commits from caption data model (90ce9f0) through burn-in (2273a56). All 379 tests pass; verified Text panel selection, editing, and live Program preview; burn-in not yet tested on a real export. Audit of remaining FEATURES.md items in progress.

## 2026-09-29 - Montage: every FEATURES.md phase finished (branch feat/montage-editing)

- **Editing gaps closed:** Open videos from Files ready to edit, full-screen monitors, Replace With Clip, Markers panel, sequence presets and settings, dragging the Source clip (or only its video/audio) to the Timeline, direct manipulation in the Program monitor.
- **Export:** codec choice (H.264/HEVC/VP8/VP9/AV1), target bitrate, Custom range by timecodes (stands in for the work area), download to the host computer.
- **Effects:** effect presets and favourites, Track Matte Key, masks picked in Effect Controls and reshaped or drawn point by point in the Program monitor, Pen tool shapes, value/velocity graphs with Bezier influence handles (number settings only), Opacity rubber bands.
- **Time:** Time Remapping speed ramps (video only, audio not remapped), Scene Edit Detection (cut/marker/subclip; ignores Time Remapping), read-ahead decoding and a frame cache for smooth playback.
- **Phase 11:** proxies (video only; audio plays from the originals), multi-camera source sequences synced by in/out/marker, Clip › Multi-Camera switching, and the Program monitor's Multi-Camera view (click or 1–9 to switch; cuts live while playing, video only).
- **State:** FEATURES.md fully ticked (53513eb) after an audit of every sub-feature; 465 Montage tests pass. Branch needs merging into `feat/video-editor`.

## 2026-09-29 - Writer: Symbol and Wingdings bullet mapping (branch feat/writer)

- **Symbol/Wingdings support:** Word renders Symbol and Wingdings font bullets as characters in Unicode's private use area (U+F0B7 for Symbol's bullet), which browsers can't display. New `symbolFonts.ts` maps common bullet codes to their Unicode equivalents (•, ■, ◆, ✓, etc.).
- **Bullet rendering:** `listMarkers.ts` now uses `symbolText()` to map mapped bullets in the text's native font, eliminating empty boxes. Browser displays the mapped character directly from the document's text font.
- **Test coverage:** `symbolFonts.test.ts` verifies Symbol/Wingdings bullets map correctly while leaving unknown codes and other fonts unchanged. All 487 Writer tests passing.
- **Key files:** `src/apps/writer/features/lists/symbolFonts.ts`, `symbolFonts.test.ts`, `listMarkers.ts`.

## 2026-09-29 - Writer: File tab backstage with open, save, and inspect (branch feat/writer)

- **Backstage UI:** New `Backstage.tsx` and `Backstage.module.css` implement a File tab that opens an overlay panel over the ribbon, document, and status bar. Panel shows Home, Recent, and Info pages with navigation and actions.
- **Recent files & info:** `recent.ts` tracks recently opened documents; `properties.ts` displays document metadata (name, size, path, modified date) on an InfoPage. Both include test coverage (`recent.test.ts`, `properties.test.ts`).
- **File operations:** `open.ts` handles opening documents from the recent list; `context.ts` and `io.ts` updated to manage file state through the backstage. `Workspace.tsx` integrated Backstage panel; modified CSS for layout positioning.
- **Key files:** `src/apps/writer/features/file/Backstage.tsx`, `InfoPage.tsx`, `open.ts`, `properties.ts` (+test), `recent.ts` (+test), `context.ts`, `io.ts`, `save.ts`, `Workspace.tsx` (+CSS).

## 2026-09-29 - Writer: Print documents from File › Print with page range and previews (branch feat/writer)

- **Print UI & preview:** File › Print and Ctrl+P show a print dialog with previews of each page, configurable page range (all, current page, or range like 1-3…), and print layout settings matching Word.
- **Page range logic:** `pageRange.ts` parses and validates user input; `pageCopy.ts` copies page content with styling preserved; `printPages.ts` orchestrates multi-page printing; `print.ts` manages print settings and state.
- **Components & styling:** `PrintPage.tsx` renders each page in the preview; `Print.module.css` handles layout and print-specific styling. Integration with `PrintLayout.tsx`, `store.ts`, `Backstage.tsx`, `context.ts`, and `Workspace.tsx`.
- **Testing & verification:** Full check (eslint, tsc, prettier, tests) passed; tested page copies and print frame in browser against Print Layout mock; export to PDF follows in next phase.

## 2026-09-29 - Writer: Right-click menu and clipboard group refactoring (branch feat/writer)

- **Right-click context menu:** Added right-click support across the document for Cut, Copy, Paste, Font, Paragraph, links, comments and table commands. Right-clicking outside selection moves cursor there first (Word behavior). Table-specific options include Insert/Delete for rows and columns, plus Merge and Split Cells. Link context menu offers Edit, Open, Copy and Remove Link. New Comment disabled in headers, footers and notes.
- **Clipboard refactoring:** Separated Cut, Copy and Paste from the Clipboard group in the ribbon, enabling shared access between ribbon buttons and right-click menu without duplication.
- **Key tips and search:** Added key tips system to reach every ribbon command from the keyboard with Alt+letter combinations. New Search box in title bar lets users find and run commands by name.
- **Commits:** Three commits (f5d3a88, 3f8e7ca, 338e0f7); Writer roadmap complete with 524 tests passing and full check (formatting, lint, type check) confirmed before each commit. Known gaps documented: File tab's pages not tested in browser, PDF opening has rendering limitations, print only works in Print Layout mode.

## 2026-10-02 - Sheets: math and statistics functions (branch feat/sheets)

- **Function library:** 14 commits adding ~220 math and statistics functions: ROUNDUP, CEILING, FLOOR, logarithms, powers, combinations (rounding/arithmetic); SUMIFS, COUNTIFS, SUBTOTAL, AGGREGATE (totals); trigonometric and hyperbolic functions, MMULT, MINVERSE (matrices); LINEST, TREND, hypothesis tests (regression); normal, t, chi-squared, F, binomial, Poisson, gamma, beta and Weibull distributions; medians, percentiles, ranks.
- **Bug fix:** SUMIF now returns the error from a matching cell (matching Excel behavior).
- **Testing:** All 909 Sheets tests pass; type checking is clean. Merged into feat/sheets branch.
- **Known gaps:** FORECAST.ETS family skipped; SUBTOTAL lacks filter detection until filters are implemented; SUBTOTAL/AGGREGATE don't auto-recalculate on row hide/show.

## 2026-10-02 - Sheets: refactored shared Office UI kit (branch feat/sheets)

- **Office UI kit extraction:** Moved Writer's ribbon, dialogs, colour pickers, and title bar into reusable `components/office/` shared by Sheets and Writer. Each app now sets its own brand colours. Seven refactor commits extracted and integrated these components.
- **Writer integration:** Writer's UI renders identically to before the refactor; all shared components work seamlessly across both apps. Type checks are clean and 1,822 of 1,825 tests pass (only 3 unrelated game bot timeouts).
- **Architecture:** Shared UI components live in `components/office/` while Writer's File tab (backstage/data model) and Alt key-tip overlay remain app-specific. Sheets will need its own versions in later phases.
- **Background work:** Formula engine and number-format agents still running; they will merge into the branch before the next wave (main window, function library, and `.xlsx` file I/O).

## 2026-10-02 - Sheets: text, logic and working-day functions rebased and merging (branch sheets/fn-text → feat/sheets)

- **Rebase completed:** Rebased `sheets/fn-text` branch (text manipulation, logical operators, date/time, and working-day calculations) onto `feat/sheets` main branch, resolving merge conflict in `functions/index.ts`.
- **Functions added:** 40+ new functions across date/time (DATE, TIME, YEAR, MONTH, DAY, HOUR, MINUTE, SECOND, WEEKDAY, WEEKNUM, ISOWEEKNUM, EDATE, EOMONTH, DATEDIF, DAYS, DAYS360, NETWORKDAYS, WORKDAY, YEARFRAC) and text functions (text splitting, joining, searching, replacing, date/time parsing like DATEVALUE, TIMEVALUE).
- **Test coverage:** 172 new tests for date/time functions (serialization, parts extraction, arithmetic, day-count basis for YEARFRAC, holiday handling); 88 tests for working days (NETWORKDAYS, NETWORKDAYS.INTL, WORKDAY, WORKDAY.INTL with weekend codes/masks, YEARFRAC). All tests passing post-rebase.
- **Merging:** Type check, ESLint, and Sheets test suite running via background agent to verify before auto-merge into `feat/sheets`.
- **Key files:** `dateTime.ts` (260+ lines, date arithmetic), `workdays.ts` (260+ lines, weekday counting and fractional year calculations), `dateTime.test.ts` (+172 tests), `workdays.test.ts` (+88 tests).

## 2026-10-10 - Code: language servers for IntelliSense

- **Language servers:** Added a built-in workbench extension that, when a file in a language VS Code only colours is opened, starts that language's server in the machine for completions, hovers, problems and go to definition. It offers to install the server's Alpine packages first if they are missing.
- **Key files:** `apps/web/src/apps/code/workbench/languages/extension.ts` and `languages/servers.ts` (new); `apps/web/src/apps/code/workbench/start.ts` registers it alongside the run button and shell tasks.
- **Decisions:** Each server is declared in `servers.ts` with its VS Code language ids, start command and Alpine packages, and each is controlled by its own setting. Uncommitted.

## 2026-10-31 - 3D intro room merged into the web app (branch feat/video-editor)

- **What:** The Three.js room (`intro/`) now lives in `apps/web/src/intro/` and is the site's front page. The power button calls `onPower` (starts Linux via `startSystem()` and loads the desktop chunk during the ~5 s fly-in); when the monitor fills the screen the room disposes itself (WebGL context, overlays, listeners) and `onHandoff` mounts `<App />`, then a black `.intro-curtain` fades off the boot screen.
- **Entry:** `apps/web/src/main.tsx` decides: dev hash pages (`#icons`, `#genie`), `?skip-intro` → desktop directly, otherwise the room (lazy-loaded so three.js stays out of the main chunk). The desktop chunk is prefetched on idle. If the room throws, it goes straight to the desktop; no WebGL 2 keeps the original fallback card.
- **Decisions:** Room text uses the desktop's variable Inter / JetBrains Mono (`"Inter Variable"`, `"JetBrains Mono Variable"`) instead of separate static fonts; only `three`, `@types/three` and `@fontsource/caveat` were added. Room globals are scoped to `body.in-room`. `VITE_OS_URL` is gone; `VITE_DEVELOPER_URL` still sets the notice's portfolio link. The old standalone `intro/` package was removed from the workspace (copy kept in the session scratchpad).
- **Commits:** 5 `Build:` (boundaries, resolver, three, @types/three, caveat), `Update:` room + hand-off, `Chore:` changelog. The Montage boundaries block in `eslint.config.js` was left uncommitted.

## 2026-11-01 - Intro room: look around, furnished, neon sign and LED bar replaced (branch feat/video-editor)

- **Look around:** Drag, pinch, wheel or arrow keys orbit the camera round a pivot inside the room (`camera/look.ts`, `camera/rig.ts`); a "Drag to look around" tip hides on first drag. The power button and notice still fly in from any heading.
- **Replaced:** the "</>" neon sign became a wall clock (`clock.ts`); the LED bar under the shelf became a brass swing-arm wall sconce with a spot on the PC (`sconce.ts`).
- **Added:** window in the left wall with a night sky, moon and city (`window.ts`, `nightView.ts`, left wall is a ShapeGeometry with a hole); bed, nightstand and bedside lamp (`bed.ts`, `fabric.ts`); door, wardrobe, rug, floor plant, ceiling light, framed print, guitar (`door.ts`, `wardrobe.ts`, `decor.ts`, `decorTextures.ts`). Positions live in `shared/layout.ts` (`WINDOW`, `BED`, `NIGHTSTAND`, `DOOR`, `WARDROBE`).
- **Decisions:** No glowing fixtures (user dislikes neon/bloom): lamps stay under the bloom threshold, the print has a faint emissive map instead of a light. Fill comes from a stronger hemisphere light (1.1), the window's RectAreaLight (3.2) and the bedside PointLight (1.5, 4.2 m). `oak(seed)` is shared from `textures.ts`.
- **Commits:** clock, sconce, look-around, window, bed, oak refactor, furnishing, fill light, changelog.

## 2026-11-01 - Intro room: day/evening/night by the clock, realism pass (branch feat/video-editor)

- **Time of day:** `features/daylight/index.ts` picks day (6:30–17:00), evening (17:00–19:00) or night from the local clock, rechecks every 20 s and eases between looks (1.6 s). The corner button steps day → evening → night; a pick holds until the clock reaches its next period. `?time=day|evening|night` pins a look. Tests in `features/daylight/index.test.ts`.
- **How looks blend:** every part exposes a `Daylight = (t) => void` with night 0, `EVENING` 0.5, day 1. `lightBlend` / `hemisphereBlend` take an optional evening look; `lerp3` keys a number; `lampOn(t)` is how far lamps (bedside, sconce, fairy lights) are on — full through the evening, out by ~0.7. `TimeOfDay` lives in `shared/render/daylight.ts` because controls can't import the daylight feature.
- **Evening:** sunset sky and dusky city in `windowView.ts` (three-way crossfade shader), orange low sun, lilac hemisphere, exposure 1.15, night reflections kept until t 0.75.
- **Night brightness:** hemisphere 2.2, moon 1.4, window 5, exposure 1.3, lamp fills raised — the whole room is readable while still night.
- **Realism pass:** draped cloth (`room/cloth.ts`: `drape`, `drapeSurface`, `pillow`) for the duvet, turn-back, throw and pillows; printed pizza lid; fairy lights off by day; look-around tip moved bottom left.
- **Rejected:** a chair at the desk — the start camera sits at x 0.76, so any chair there hides the monitor; it stays rolled by the window.
- **Process:** the user asked for a harsh critic agent loop until it approves; round 1 gave 31 items, round 2 running.

## 2026-11-01 - Intro room: detailed desk lamp, casement window, radiator and rubber duck (branch feat/video-editor)

- **Desk lamp (committed):** hinge barrels with ribbed tension knobs, two coil springs on the lower arm, rolled rim and socket on the shade, rocker switch, and a cloth cable running down the arm and off the back of the desk.
- **Window and radiator (uncommitted):** the floating "L-shaped" handle outside the window was the window handle, so the window is rebuilt as a casement with frame, mullion and transom, two opening sashes with rubber seals, glazing beads, a dark spacer bar in the double glazing, lever handles, barrel hinges and trickle vents. The radiator is now three-column cast-iron sections with hubs, feet, a thermostatic valve, lockshield valve, bleed screw and copper pipes into the floor.
- **Rubber duck (uncommitted):** sculpted vinyl body with raised tail, wing bumps, two-part bill and painted eyes with glints.
- **Status and decisions:** lint and type-check pass. Browser check is blocked because the page does not load while the tower agent's `gpuTexture` import is half-finished in `features/computer/tower.ts`. Next: verify in the browser, commit each piece, then run the next critic pass.

## 2026-11-01 - Intro room: PC internals, extension lead and crumpled paper (branch feat/video-editor)

- **PC tower:** the glass case now holds a full motherboard with RAM, a 240 mm AIO liquid cooler, a graphics card with fans, and individually sleeved 24-pin, 8-pin CPU and PCIe cables. The coloured RGB lights are replaced by one soft warm-white light.
- **Desk power:** a six-way extension lead with socket wells, angled plugs, a lit rocker switch and a USB-C charger. Cords hang behind the desk and run along the floor into their plugs; the lamp's flex now reaches the strip, and a white lead runs over the skirting to a wall socket.
- **Clutter:** paper balls are crumpled with sharp creases and facets, each with its own folds, and the bin gets a rolled rim.
- **Key files and decisions:** `intro/features/computer/tower.ts`, `towerCooler.ts`, `towerGpu.ts`, `towerCables.ts`, `fan.ts`, `textures.ts`; `intro/features/room/power.ts`, `clutter.ts`, `shell.ts`. Tower internals are split into their own modules to stay under the 1000-line cap. Work is committed in small `Style:` commits, one per piece.

## 2026-11-01 - Intro room: critic round 3 fixes, chair, rug, backpack, walls, boot splash (branch feat/video-editor)

- **Chair and rug:** a quilted racing chair (`room/chair.ts`, `chairParts.ts`) pulled out side-on at x 0.5 so it doesn't hide the desk; a kilim rug (`rug.ts`, `rugTextures.ts`) woven knot by knot in five yarns with abrash, a binding, fringes and a curled corner.
- **Clutter and walls:** perforated steel bin, a slumped backpack with a strap flopped on the floor (`backpack.ts`), and a per-wall wear decal (`wallWear.ts`) for grime above the skirting and in corners, rubber scuffs and switch fingermarks.
- **Window:** the glazing's opacity and reflection rise at night via a daylight hook from `windowFrame.ts`; the sill is darker satin so daylight doesn't burn it out.
- **Boot:** the monitor wakes to a firmware splash after the POST beep (`computer/screenSplash.ts`, an emissive map), so the fly-in no longer sits on a black panel.
- **Parallel workers:** bed (duvet drape, pillows, headboard), input devices (desk mat, keycaps, mouse seams), tower (glass, PSU window, cable routing, fans, board) and desk props (duck, headphones, phone with fingerprints plugged into the charger, folded printout, webcam clip) each committed their own pieces.
- **Process notes:** more than ~5 WebGL tabs exhausts the GPU (black scenes, textures not uploading); keep one tab per agent. "Two plastic boxes" from the user was read as the desk book stack and replaced with a pothos.

## 2026-11-01 - Code workbench: built-in language servers for IntelliSense

- **What was built:** a built-in `language-servers` extension starts a language server in the machine for files in languages the workbench only colours (Python, C/C++, Go, Rust, Lua, TOML), giving completions, hovers, problems and go to definition. If the server is missing, the user is offered an install, run as `sudo apk add` in a terminal task so sudo can prompt.
- **Key files:** `apps/web/src/apps/code/workbench/languages/extension.ts` (extension, LanguageClient per server, install prompt, restart command), `languages/servers.ts` (server table and `serverFor`), registered from `workbench/start.ts`; `apps/web/vite.config.ts` and `eslint.config.js` also changed in this turn.
- **Decisions:** each server has its own `nimbus.languageServers.<id>` boolean setting, and "Don't Ask Again" turns that server off. Servers are stopped on `pagehide` because the page cannot end them itself. TOML is registered as a language because the workbench has none of its own.

## 2026-11-01 - Intro room: lighting, surfaces and clutter realism pass (branch feat/video-editor)

- **What was built:** a realism pass on the 3D intro room. Daylight comes through the window and a low gold sun rakes through it at dusk. Surfaces got real materials: a walnut desk top glued from staves under a satin lacquer, oak floor boards, finer wall paint, softer scuffs. Desk and clutter were detailed: lamp light pools on the desk and wall, keycap legends print sharp, cables run visibly from plug to device, and the moving boxes are dented, crushed corrugated board.
- **Key files:** `apps/web/src/intro/features/room/windowFrame.ts`, `room/windowReflection.ts` (new), `room/lampShade.ts`, `room/sconce.ts`, `room/bed.ts`, `room/headphones.ts`, `apps/web/src/intro/features/computer/mouse.ts`.
- **Decisions:** the window is exposed like a camera for the room, so the view outside burns out by day rather than being lit separately. Pore glints on the wood were removed because they read as bright dashes. Each part was committed on its own, and more than ~5 WebGL tabs at once were avoided because the GPU drops scenes.

### 2026-11-01 — Room critic round 4 fixes (stopped early, user away)

- Five parallel workers fixed most critic round 4 items. 31 commits after 50ab001b: oak floor, walnut desk, fine paint, rubber scuffs, monstera halo and leaves, night window mirror, curtains, window-lit day, dusk sun, lamp cones, tower glass, clock follows ?time, desk lamp springs, matte keycaps, cords at the power strip, mouse, phone prints, can lids, headband caps, rug, books, backpack, boxes, hoodie.
- Not done: outside building depth, webcam lens highlight, sticky-note curl, tower power-on visibility, lived-in clutter beyond the hoodie (slippers, door hooks, bedside charger, laundry).
- Unverified on screen: hoodie (final), boxes, can lids, headband caps, screen day reflection, power-on spill, curtains at night.
- Known issue: after a WebGL context loss the room stays black until reload.
- Next: run another harsh critic round, then the CHANGELOG Chore commit.

## 2026-11-01 - Intro room: critic round 5 fixes (hint, notice board, desk props, fixtures) (branch feat/video-editor)

- **Hint and buttons:** the hint underline sits closer under its text, and the arrow points at the power button from any camera angle. "Back to room" is now a labelled pill at the bottom left, and the time button is a labelled chip; both animate.
- **Notice board and desk:** a handwritten note explains why the OS is slow on low-end devices (no bullet points). The board now holds programmer items (git log strip, shortcut cheat sheet, rubber duck photo, sticky notes). The "~60 MB" download size and commit hashes on it are placeholders, not real figures. The desk has slim blue and watermelon Spinner cans modelled on Sri Lankan shop photos; the shelf has 11 real books (the "Five minute rule" was read as _The 5 Second Rule_).
- **Fixtures:** the guitar's sound hole is rebuilt. The window flicker fix is written but not applied; the wall lamp and chair back are unchanged. Book titles have not been checked for legibility in the room.
- **Status and decisions:** the four other workers committed their finished pieces and closed their tabs. The computer worker is still fixing the RGB power-button glow, so its work is not finished. Tabs are run one worker at a time to avoid exhausting the GPU.

## 2026-11-01 - Intro room: PC RGB lighting and window reflection fix (branch feat/video-editor)

- **What was built:** the PC's RGB lights now show when the power button is pressed. The power button has an always-lit ring: soft blue while the PC is off, cool white once it is on. Fan colour and the memory, pump and GPU lights, which had been greyed out or nearly off, are visible again after the real-looking fans replaced the lit-ring fans.
- **Key files:** `apps/web/src/intro/features/room/windowFrame.ts` and `room/windowReflection.ts` (window mirror no longer reflects the window's own frame, which made edges shimmer as the camera moved).
- **Decisions:** the window mirror takes a list of hidden objects and hides them only while it renders the reflection, so the frame stays visible. Workers run one at a time, one browser tab each, to avoid exhausting the GPU; this was saved as a standing rule for later sessions.
- **Open:** the fixtures worker (wall lamp alignment, guitar checks, chair back) was still running when this entry was written, and the hint, buttons, notice board and books have not been re-checked on screen.

## 2026-11-01 - Intro room: fixture fixes (window, wall lamp, chair, notice board)

- **What was built:** the fixture fixes from critic round 5 are now committed. The window frame and handles no longer flicker as the camera moves, because the glass reflection no longer redraws the window's own frame. The wall lamp's light cones open from the shade's rims, so the light is no longer shifted to one side. The chair back has red piping, stitching and a small diamond emblem, and the hoodie is off it. The notice board's git log no longer mentions the hoodie.
- **Key files:** `apps/web/src/intro/features/room/windowFrame.ts`, `room/windowReflection.ts`, `room/sconce.ts`, `room/chair.ts`, `room/chairParts.ts`, `room/hoodie.ts` and `room/softTube.ts` (both deleted), `apps/web/src/intro/shared/layout.ts`, `apps/web/src/intro/features/notice/pinnedTextures.ts`.
- **Decisions:** the hoodie was removed rather than restyled, because it was what made the chair back read oddly. The window mirror hides the frame only while it renders the reflection. The guitar's sound hole needed no further change.
- **Open:** the hint arrow, "Back to room" and time button checks, and the power-button note placement were still in progress when this entry was written.

## 2026-11-01 - Intro room: hint arrow and labelled controls checked (branch feat/video-editor)

- **What was built:** the hint's arrow points at the power button from any camera angle, checked by orbiting to the angled view. When there is no room above the button, the power-button note sits beside it with a long curved arrow instead of dropping below it. "Back to room" is a light pill at the bottom left that slides in and out, and Esc does the same. The time button is labelled "Switch to Day / Evening / Night"; its icon turns and a spinner ring runs while the room re-lights. All of this was checked in the browser and is committed (31857221, 3b5165f4, 7fe91c65, d8ee0604).
- **Key files:** `apps/web/src/intro/features/hint/index.ts` and `hint/hint.css`; `apps/web/src/intro/features/controls/index.ts` and `controls/controls.css`, wired in `apps/web/src/intro/app/intro.ts`.
- **Decisions:** the note tries placements beside the button before the ones below it, and slides down from the top edge rather than running off screen. The Back button's slide-out is its click feedback, because the camera flight starts slowly (about 150–200 ms before it visibly moves).
- **Open:** the notice board worker (`features/notice/`) is still running: it is checking the pinned items by day and night and replacing the made-up download size, so that part is not complete. The book titles have still not been checked for legibility.

## 2026-11-01 - Intro room: notice board finished (branch feat/video-editor)

- **What was built:** the notice board's pinned items are bigger and spread across the cork, and a hand-sketched Big-O chart fills the bottom. Pins go through a top margin, clear of the printed text. Two clipping bugs are fixed: `git log` lines no longer run off the strip, and "MY MACHINE" no longer runs into the sticker's ring. The architecture card's made-up "~60 MB" now reads "~8 MB to boot, the rest on demand". That is the boot snapshot (5.1 MB), v86.wasm (2.1 MB), the BIOS files and the file index; the 121 MB Linux file system is fetched one file at a time as needed. Checked by day and by night (4984c128, f845a1d9).
- **Key files:** `apps/web/src/intro/features/notice/pinned.ts` and `notice/pinnedTextures.ts`.
- **Open:** the note still says "It has to download a lot first". The hint may float over the board at some window sizes. The props worker is now checking that the book titles can be read and looking closely at the cans.

## 2026-11-01 - Intro room: book spines and Spinner cans checked (branch feat/video-editor)

- **What was built:** the shelf's book spines now read top to bottom, as English editions do. The serif and two-line titles are bold and readable, and authors' names are no longer cut off. On the watermelon Spinner can, the slice and the flavour text now sit on the front. All three cans are turned so their logos face the room, including the empty one on its side (13565b45, 729377b9, 3cabc4a0, 4078f16d).
- **Key files:** `apps/web/src/intro/features/room/bookSpines.ts`, `room/spinnerCan.ts`, `room/props.ts`.
- **Open:** the thin Kleon spines are only just readable from the default view. The cricket ball on the can logo is small, the price sticker repeats on several spines, and the Ikigai spine colour is a guess.

## 2026-11-01 - Intro room: critic round 6, window fixes (branch feat/video-editor)

- **What was built:** the window frame, handles and radiator no longer break into flickering dashes from angled views. Three causes were fixed:
  - The light coming in through the glass now hangs just inside the window, so it no longer lights the glass-facing sides of the trim.
  - A new `fadeGrazingLight` material helper in `shared/render/materials.ts` drops direct light on faces seen almost edge-on.
  - The glazing beads now fill back to the glass.
- **Also built:** the office windows in the distant skyline are dimmer, and the evening glass reflection is fainter. By day the upper panes show sky instead of blowing out to white (39a30241, 34dc36cd, 95dbd59a, 832829f6, 04b3f8c1, e020ada5).
- **Decisions:** the "different room" the critic saw in the glass is this room's own mirror image (the bed reads as a sofa), so it was dimmed at evening rather than removed. The critic's suggestion to switch the power ring off was declined, because the user asked for an always-lit ring.
- **Open:** from a steep angle near the wardrobe, the top-left panes can show black past the sky backdrop. The PC worker is now running (glass, full RGB rings and spill, per-key keyboard glow, interior detail). After it: lighting, then the chair, guitar and furniture, then the hint and notice board close-up, then another critic pass.

- PC critic round (2026-11-01): smoked side glass, full fan rings plus a soft interior RGB light, per-key keyboard underglow, GPU cables bending off the card's top edge, a flush top filter, a looped 24-pin, a finned left VRM heatsink, a chipset cover and a smaller mouse logo that no longer blooms

## 2026-11-01 - Intro room: PC critic round fixes (glass, RGB, keyboard, internals)

- **What was built:** the PC in the intro room now reads correctly from every angle and time of day. The side glass is clear smoked glass with no milky haze by day. Each fan shows a full coloured ring, and the RGB tints the case interior, the glass and a little of the desk. The keyboard lights per key, shading violet to teal with dark gaps between keys.
- **Internals:** the graphics card's power cables bend down off its top edge, the top dust filter is a flush fine mesh, the 24-pin loops from the board, and a finned VRM heatsink and a fuller chipset cover were added. The mouse's pink smudge is now a small, crisp cloud logo.
- **Key files:** `apps/web/src/intro/features/computer/` (`towerGlass.ts`, `towerMaterials.ts`, `tower.ts`, `towerLeds.ts`, `fan.ts`, `keyGlow.ts`, `keyboard.ts`, `towerCables.ts`, `towerSpec.ts`, `towerBoard.ts`, `towerCase.ts`, `caseTextures.ts`, `mouse.ts`, `index.ts`).
- **Decisions:** the power ring stays always lit, as the user asked, so the critic's suggestion to switch it off was declined. The PC's interior light is a soft wash with no hot spots. **Open:** the new heatsink and chipset cover are mostly hidden from normal angles, and the desk spill is subtle on purpose. Lighting (sun patch, floor, evening, wall lamp edges) is the next pass.

## 2026-11-01 - Intro room: lighting pass (day sun patch, contact shadows, evening, lamp edges)

- **What was built:** daytime light now comes in through the window as soft sky light and throws a sun patch on the rug and floor, with the far side of the room darker. Small desk and shelf props (duck, cans, mug, keyboard, books) get soft contact shadows so they sit on their surfaces. The wood floor stays the same warm brown by day as at night; the grey-purple tint came from too much specular shine at low angles. Evening reads as cool fading daylight through the window with the lamps a little dimmer. The wall lamp's light cones fade out softly instead of ending in hard lines, and the shade shows brighter bands near its rims. Five commits (05232887, d506c2db, 6b2c24cd, b7d352f2, 48fcc413).
- **Key files:** `apps/web/src/intro/shared/render/daylight.ts`, `shared/render/meshes.ts`, `features/room/lighting.ts`, `features/room/shell.ts`, `features/room/props.ts`, `features/room/lampShade.ts`, `features/room/sconce.ts`, `features/room/window.ts`.
- **Decisions:** the night mood, fairy lights, desk lamp glow and PC RGB were left unchanged on purpose. The floor fix tunes shine at grazing angles rather than changing the floor colour.
- **Open:** the chair, guitar and furniture worker was still running at the end of this turn (leather chair finish, guitar off the door, switch moved, lamp springs as coils, duvet drape, shelf bracket, backpack clearance). The hint and notice board close-up and another critic pass come after it.

## 2026-11-01 - Intro room: critic round 6, PC, lighting and furniture (branch feat/video-editor)

- **PC:** the glass side panel is clear and slightly dark at every time of day. Each fan shows a full coloured ring. A soft coloured light inside the case tints the inside and a little of the desk. Each keyboard key glows on its own. The GPU's power cables bend down off its top edge, the top filter is a flush mesh, and the mouse logo is a small crisp mark (0749e499..13046844).
- **Lighting:**
  - A shadow-casting skylight comes in through the window by day, with a lower even fill, so the far side of the room is darker.
  - A `contactShadow()` helper in `shared/render/meshes.ts` grounds the small props.
  - The floor is a `MeshPhysicalMaterial` with lower specular, so it stays the same brown by day as at night.
  - Evening gets a cool dusk fill, and the lamps dim to 80%.
  - The sconce's cones are soft (penumbra 0.7), and its shade shows bright rims (05232887..48fcc413).
- **Furniture:**
  - The chair back is leather with stitching, piping and a strapped head pillow.
  - The guitar has a joined stand yoke and a spruce grain, and sits 10 cm off the door.
  - The light switch is on the latch side, with the wall smudges moved to match.
  - The lamp springs are steel helices, and the duvet drapes over the bed's edge.
  - The shelf brackets are one-piece Ls, the book sizes vary and the tops show page edges.
  - The backpack no longer clips the wall (c988765c..1ea6bd92).
- **Open:** the hint worker is moving the chalk hint onto the wall as a decal, so it foreshortens with the wall and can't cross the monitor. Then: the notice board close-up (cork texture, paper curl, centred focus pose), then another critic pass. Weak spots: the chair reads grey in direct daylight, and the wood grain under the shelf board is coarse.

### 2026-11-01: Chalk hint as a wall decal (critic round 6)

- **Hint:** the power-button note is now a depth-tested chalk decal 4 mm off the back wall. It sits above and right of the monitor, under the shelf and left of the lamp, and is lit like the wall. It writes itself on and fades out once `computer.isOn`. `hint.css` is gone (17eda8b7).
- **Back button:** keyboard focus shows one ring inside the pill (f9f42b4f).
- **Open:** the notice board close-up worker is running (centred focus pose, cork texture, paper curl and pin shadows, one-line git log, accurate "~8 MB at boot" wording). Then another critic pass.

### 2026-11-01: Notice board close-up (critic round 6, item 14)

- **Focus view:** on landscape screens, clicking the board frames the whole board, centred. Portrait screens still go close on the note (2979838b).
- **Normal maps:** a shared `normalTexture` builds them about 10× faster (aad66f0a).
- **Cork:** `features/notice/cork.ts` draws a seamless tan cork tile with granules, flecks, old pin holes and a bump map (34ac556c).
- **Paper:** sheets lift a few mm at their bottom edges, and the sheets and pins cast soft shadows onto the cork (cdc08f8d).
- **Git log strip:** one crisp line per commit (33f92b8b).
- **Note:** says that only about 8 MB downloads before boot and the rest streams in (787140c8).
- **Weak spots:** the curl is subtle head-on, and there are no shadows where notes overlap other paper. The worker once saw the chalk hint cut off at "turn on the co".
- **Next:** critic round 7.

### 2026-11-01: Front power button and staged RGB boot

- The user stopped critic round 7 and asked for direct fixes instead.
- **Power button:** an 18 mm button on the tower's front face, in a metal collar with an always-lit ring (`towerIo.ts`).
- **Chalk note:** the arrow aims at the button, and the text always writes out in full (d5ae5707, 9921d869, d522ac63).
- **More RGB:**
  - Front edge strips (`frontStrips.ts`) and a light bar on each RAM stick.
  - The pump and graphics card strips are brighter.
  - `rgb.ts` stages the boot: ring blink, then fans, pump, RAM, graphics card, fans one by one, front strips and keyboard, then a rainbow wave. The monitor wakes at 4 s, and `powerOn` resolves at about 4.9 s, so the camera holds on the room (6f2ae56b..048b6e8e). Changelog in 922f77a5.
- **Weak spots:** the 5 s pacing hasn't been watched at full frame rate. By day the RAM and graphics card strips are faint. There is still a pale blob behind the tower top.
- **Next:** the 48 Laws of Power face-out book, then the window reflection flicker.

### 2026-11-01: The 48 Laws of Power, face-out

- **Book:** _The 48 Laws of Power_ stands face-out at the left end of the shelf, leaning back about 6°.
  - `displayBookCover.ts` paints a parchment cover with a red "48", a red and black frame, and a laurel and crown.
  - `displayBook.ts` builds a 15.2×22.9×3.5 cm paperback with a printed spine.
- **Shelf props:** the succulent, Rubik's cube and robot moved right to make room, and the books' contact shadow is wider (d0c0bc47, af4420aa). Changelog in 77ae9cf4.
- **Weak spots:**
  - The prop positions in `props.ts` are hard-coded.
  - Didot and Bodoni are Mac fonts; other systems fall back to Times.
- **Next:** the window reflection flicker worker.

### 2026-11-01: Window reflection flicker

- **Root cause:** lit details in the mirrored room were thinner than one pixel of the half-resolution mirror, which the glass read with a single bilinear lookup. Sub-pixel camera moves made them blink fully on and off. Bloom, z-fighting and feedback were ruled out.
- **Fix:** 4× MSAA plus a 4-tap shader read, half a pixel apart, that gives the brightest readings the least weight (`windowReflection.ts`, b1433141).
- **Result:**
  - Night, front view: brightness pops drop from 1592 to 101.
  - Evening: pops drop to 0.
- **Weak spots:**
  - Very thin slivers still vary ±15–30% at night from angled views.
  - The street-view windows and plant leaf edges still shimmer slightly.
- **Next:** all four of the user's latest items are done. Waiting for feedback.

### 2026-11-01: Wastepaper bin

- **Problem:** the bin was a hollow, see-through cylinder with paper balls floating at the rim, its alpha-tested holes shimmered, and the floor balls were identical icosahedra.
- **Refactor:** `bin.ts` split out of `clutter.ts` (5517dc14).
- **Bin:** the holes are alpha-blended through a mipmapped alphaMap, with a satin powder coat, a rolled rim, a beaded foot and a contact shadow (e2881980). The holes were later made finer (f2e7bd0b).
- **Paper balls:** `binPaper.ts` crumples each into its own creased shape with a printed, ruled or plain texture (e46e5cd8).
- **Contents:** `binContents.ts` fills it with packed paper, a crushed Spinner can, a "standup 10:00" sticky note and a curled printout (59a1bd5c). Changelog in 4328ba64.
- **Weak spots:**
  - The pile is about 76k triangles in 3 draw calls; worth trimming for low-end devices.
  - The paper behind the mesh is a little bright at night.

### 2026-11-02: 3D room performance (in progress)

- **Housekeeping:** committed the pending work: language servers, the LAN dev server, Montage lint boundaries, `.playwright-mcp/` ignored, and work-tree.md.
- **Profile, M2 at pr 1:**
  - 71–90 ms per frame at night, 85–99 ms by day.
  - 1730 draws per frame: GTAO re-renders the scene.
  - 17 lights per fragment. By day 14 of them are at intensity 0.
  - MSAA 4 on both composer targets.
  - The window reflector adds 35 ms when in view.
  - Continuous render with no idle gate.
  - About 400 MB of textures.
  - About 13 s to the first frame on dev.
  - The room renders about 14.6 s after power-on because dt is clamped.
- **Plan, sequential:**
  1. Bench and render on demand.
  2. Light sets per time of day, plus spots instead of points.
  3. Material cache and static batching, plus a reflection layer.
  4. Tessellation, time-sliced build, texture sizes and cache.
  5. AO without a second scene pass.
  6. Low-end tier, watchdog and fallback.
- Each step is pixel-diffed against a baseline bench.
- **Step 1 done** (9172d6bd..2a3c1553). The bench diff against the baseline is 0.
  - A dev-only `?bench` lives in app/bench.ts and app/benchDiff.ts.
  - Render on demand: idle drops from 11.8 renders/s to 1, and to 0 when the clock is off screen.
  - Moving frames draw at the governed resolution, still frames at full, with two pre-allocated composer chains so switching is free.
  - rt2 has no MSAA or depth: render-target memory at pr 2 drops from 835 to 563 MB, rising to 704 MB once the motion chain exists.
  - The PC skips RGB painting in standby.
  - Tweens run on the wall clock with a 0.25 s clamp.
  - Curtains and clouds freeze at rest instead of stepping.
  - Moving frames still cost about 60 ms at pr 1 on the M2.
- **Step 2 done** (2c670950..28156970). Diffs meanAbs 0, maxAbs ≤ 4.
  - Each time of day compiles only the lights it uses: day 5 of 17, evening 15, night 14. The other sets compile in the background in slices (shared/render/lightSets.ts, app/lightPlan.ts).
  - pr 1 home pose: night 55 → 37 ms, day 57 → 26 ms, evening about 20% faster.
  - Programs after the first frame: 140 → 83, about 428 once every set is compiled (a memory concern on mobile).
  - Only the sun's shadow map redraws on each fade frame.
  - A time toggle right after load waits about 8 s for its set, down from 22 s.
  - Spots instead of points gained nothing in r186, so they were left as they are.
- **Step 3 done** (66b95a7c..382df246). meanAbs ≤ 0.002, with only isolated edge pixels changed (world-space rounding).
  - Materials 486 → 424. Meshes 1224 → 410: static parts merged per part of the room in shared/render/staticBatch.ts.
  - AO normals drawn from 18 stand-ins on layer 30. The window mirror draws only layer 29 (shared/render/mirrorLayer.ts).
  - Draws: home 1730 → 484, corner night 3918 → 1027. Main-thread ms 30–55% lower.
  - Total frame ms barely moved at night: it is GPU pixel bound (lights per pixel, AO, mirror resolution).
  - Anything added to the scene after the build must join layers 29 and 30 by hand.
  - Canvas-textured meshes (about 159) still draw one by one; atlasing them is the next draw-call win.
- **Step 4 done** (b6ab383f..6c0fa772). Diffs ≈0; close-up crops show only isolated edge pixels.
  - Triangles at home 1.97 M → 1.52 M: duck, lamp springs, rug (analytic normals), mouse, mat binding, bin paper.
  - The build yields between pieces. Textures upload in 40 ms slices and post shaders compile with compileAsync while loading (shared/render/textureUpload.ts, warmPasses.ts).
  - First-frame cost 1.24 → 0.59 s, longest task 2.27 → 1.65 s. Navigation → first frame unchanged within noise.
  - Texture memory 406 → 394 MB. Canvas caching was skipped (invalidation not clean).
  - Left: moving boxes, desk props and window view are still 0.8–1.9 s single builders.
- **Step 5 done** (d215f31e, 7aa5e90b). meanAbs 0, maxAbs 1.
  - The window mirror draws only the scissored patch where the glass is on screen.
  - shared/render/lightSkip.ts patches three's light loop to skip lights that add exactly zero (outside the cone, past the range, behind the surface), with their shadow lookups.
  - pr 1: night home 37 → 25 ms, corner 47 → 32. Evening home 48 → 28, window 49 → 23. Day unchanged (15–24 ms).
  - Rejected because visible: half-res AO (outlines in thin gaps), fewer AO samples, mirror without MSAA (flicker), MSAA off in motion (crawling edges).
- **Step 6 done** (1beeac55..64c381d1): medium and low tiers, a live watchdog and a skip to the desktop. High is unchanged (diff 0).

## 2026-11-02 - 3D room: render on demand and governed resolution

- **Built:** the room now renders only when something changes. Idle drops from 11.8 to 1 render/s, and to 0 when the clock is off screen. Moving frames draw at the governed resolution and still frames at full, with the bench diff at 0.
- **Files:** `apps/web/src/intro/app/intro.ts`, `apps/web/src/intro/features/room/clock.ts`, `apps/web/src/intro/features/room/index.ts`, plus the dev-only `app/bench.ts` and `app/benchDiff.ts`.
- **Decisions:** two pre-allocated composer chains so switching resolution doesn't reallocate. The second chain has no MSAA or depth. Render-target memory at pr 2 drops from 835 to 563 MB (704 MB once the motion chain exists). Tweens run on the wall clock with a 0.25 s clamp.

## 2026-11-02 - 3D room: light sets per time of day

- **Built:** each time of day compiles only the lights it uses (day 5 of 17, evening 15, night 14). The other sets compile in the background in slices, so a time switch never freezes the tab. Pr 1 home pose: night 55 → 37 ms, day 57 → 26 ms, evening about 20% faster. Pixel diff max ≤ 4/255, mean 0.
- **Files:** `apps/web/src/intro/shared/render/lightSets.ts`, `apps/web/src/intro/app/lightPlan.ts`. Fade frames redraw only the sun's shadow map.
- **Decisions:** spots instead of points gained nothing on r186, so they stay as they are. A time switch in the first seconds after load waits about 8 s (was 22 s) for its set. Compiled programs rise from 83 to about 428 once every set is built, a memory concern on mobile.

## 2026-11-02 - 3D room: static batching and AO stand-ins

- **Built:** static room parts are merged into one mesh per part of the room, and parts built alike share one material. Draw calls fall from 1730 to 484 at the home view and from 3918 to 1027 in the night corner. Main-thread time per frame is 30–55% lower, but total frame time barely moves at night because the GPU is pixel-bound. Pixel diff is meanAbs ≤ 0.002.
- **Files:** `apps/web/src/intro/shared/render/staticBatch.ts`, `apps/web/src/intro/shared/render/materialDedupe.ts`, `apps/web/src/intro/shared/render/mirrorLayer.ts`. Clickable and animated meshes stay separate; instanced meshes are never folded in.
- **Decisions:** ambient occlusion normals draw from 18 simplified stand-ins on layer 30, and the window mirror draws only layer 29, so it skips tiny dull props. Anything added to the scene after the build must join layers 29 and 30 by hand. Canvas-textured meshes (about 159) still draw one by one; atlasing them is the next draw-call win.

## 2026-11-02 - 3D room: incremental build, warm passes and lighter assets

- **Built:** the room is built in pauses so the loader keeps animating. Textures are uploaded and post-processing passes compiled during the loading screen, so the first frame drops from 1.24 s to 0.59 s. Longest freeze fell from 2.3 s to 1.65 s. Starting view triangles fell from 1.97 M to 1.52 M (about 22%), and texture memory from 406 to 394 MB, with no visible pixel change.
- **Files:** `apps/web/src/intro/shared/render/warmPasses.ts`, `apps/web/src/intro/shared/render/textureUpload.ts`, `apps/web/src/intro/shared/render/stage.ts`, `apps/web/src/intro/features/room/index.ts`, plus triangle reductions in `duck.ts`, `lampParts.ts`, `rug.ts`, `binPaper.ts`, `clutter.ts`, `decor.ts`, and `apps/web/src/intro/features/computer/mouse.ts`, `peripheralsMat.ts`, `keyLegends.ts`. Commits b1682fdc, a5d2bede, 6c0fa772.
- **Decisions:** only parts that showed no difference on close-up crops were reduced. Curtains, box edges and the paper balls that miss the bin keep full detail. Generated-image caching between visits was skipped because keeping it correct was not clean enough. Moving boxes, desk props and the window view still take 0.8–1.9 s each as single builds. Step 5 (per-pixel GPU cost) is next.

## 2026-11-02 - 3D room: per-pixel GPU cost (light skipping, mirror scissor)

- **What changed:**
  - The room's shaders skip any light that adds nothing to a pixel: outside a spot's cone, past the light's range, or behind the surface. Those lights' shadow lookups are skipped too.
  - The window mirror draws only the patch where the glass is on screen.
  - Results at pr 1:

    | View | Before | After |
    |---|---|---|
    | Night, home | 37 ms | 25 ms |
    | Night, corner | 47 ms | 32 ms |
    | Evening, home | 48 ms | 28 ms |
    | Evening, window | 49 ms | 23 ms |
    | Day | 15–24 ms | unchanged |

  - The pixel diff is at most 1/255.
  - Commits: d215f31e, 7aa5e90b.
- **Files:**
  - `apps/web/src/intro/shared/render/lightSkip.ts` and its test. It is called first thing in `createStage` in `stage.ts`.
  - The scissored mirror patch is in `apps/web/src/intro/features/room/windowReflection.ts`.
- **Rejected, because they changed the picture:**
  - Half-res AO left outlines in gaps under 2 px.
  - Fewer AO samples.
  - A mirror without MSAA brought back the flicker.
  - Dropping MSAA during motion made edges crawl.
  - Bloom mip and finish-pass merges gained about 0 ms.

## 2026-11-02 - 3D room: quality tiers for weaker GPUs

- **Built:**
  - Medium and low tiers that drop the least visible costs first. High is unchanged.
  - Medium: moving frames and the mirror lose MSAA, and the pixel ratio can go as low as 0.75.
  - Low:
    - one composer chain
    - no window mirror (the baked environment sheen stands in)
    - only the current time of day's lights compiled up front
    - textures capped at 1024 texels (about 400 → 290 MB)
    - pixel ratio down to 0.5
  - Commits 1beeac55..42b4d454.
- **Files:**
  - `apps/web/src/intro/shared/render/quality.ts`: tierSettings, classifyGpu, sizeShadow/resizeShadows, and a remembered tier per GPU.
  - `apps/web/src/intro/shared/render/textureLimit.ts`.
  - `setQuality()` in `stage.ts`.
  - The window builders take the tier.
- **Decisions:**
  - `setQuality()` steps down in place without recompiling any material. This is for the watchdog; shadow sizes are uniforms.
  - A stepped-down tier is remembered per GPU in localStorage, read safely.
  - The GPU name comes from RENDERER before the debug extension, which Firefox warns about.

## 2026-11-02 - 3D room: watchdog and skip to the desktop

- **Built:**
  - A watchdog (`app/watchdog.ts`) steps the room down one tier live, without recompiling, and remembers that tier per GPU. It acts only once the governor is at its floor and moving frames still run over 50 ms, and only after the room comes to rest. It never steps up.
  - The room is skipped for the desktop, with a short notice and a spinner, in these cases:
    - WebGL2 is missing
    - stage creation fails
    - the context is lost
    - even low runs over 150 ms per frame
  - The governor now settles in about 7.8 s instead of about 20 s.
  - Commits c4136cb5..64c381d1.
- **Timings, ms per frame at pr 1 on the M2, night:**

  | Tier | ms | Render targets |
  |---|---|---|
  | high | 19–33 | 704 MB |
  | low | 9–14 | 39 MB |

- **Dev hooks:**
  - `?webgl=none` and `?webgl=fail` simulate a missing or failing GPU.
  - `__intro.slowFrames(ms)` fakes slow frames.
  - `?quality=low|medium` forces a tier and is never remembered.
- **Bugfix along the way:** a resized shadow map was never redrawn, leaving the room black after a live step down. Fixed in a2dfc187.
- **Weak spots:**
  - A live step down can't shrink textures that are already uploaded.
  - A hopeless device isn't remembered, so it spends about 10–20 s in the room on each visit.
  - Low draws still frames at the governed ratio, which can be soft.

## 2026-11-02 - Slides: a PowerPoint-like app, built from scratch

- **Built:** a new Office app with a start page and templates, slide panel and sorter, a canvas with handles, guides, grouping, align, z-order and undo, rich text with autofit, masters, layouts, themes and backgrounds, shapes, pictures with crop, tables and charts, a full-screen show with transitions, click-order entrance animations and a presenter view with notes and a timer, and a `.pptx` round trip that also opens `.potx` and `.ppsx`, plus PDF export and print.
- **Key files:** `apps/web/src/apps/slides/` (`shared/model`, `features/pptx`, `features/canvas`, `features/show`, `app/ribbon`), `FEATURES.md` there lists what was cut, and `apps/web/src/components/office/popoverClass.ts` lets an app colour its ribbon panels.
- **Decisions:** its own chart module rather than importing from Sheets, since features and apps may not cross. Things it cannot edit, such as video and SmartArt, are dropped with a warning on open. Presenter view runs in the same window, not on a second screen.
- **Not settled:** the `.pptx` output is checked only by parsing and re-importing it; PowerPoint itself was never tried.

## 2026-11-02 - Sheets: finished for a real budget or sales sheet

- **Built:** an audit of `FEATURES.md` (75 ticked, none open, the rest listed under Cut). Added File > Print and Export to PDF, pictures, Format Painter, the Format menu, Trace Precedents and Evaluate Formula. Fixed the filter menu's position, Conditional Formatting submenus, ribbon tabs and groups in a narrow window, charts plotting a column of words, opaque charts in print, Tab, Tab, Enter, and PivotTable columns that never fitted.
- **Key files:** `apps/web/src/apps/sheets/FEATURES.md`, `features/print/`, `features/filter/placeMenu.ts`, `features/pivot/fit.ts`, `features/charts/detectSeries.ts`, `apps/web/src/components/office/OfficeRibbon.tsx`, `RibbonGroups.tsx`. Commits from `c0ec6097` on.
- **Decisions:** commands not worth building came off the ribbon rather than staying dead. A PivotTable fits to its own cells, so a long title above it doesn't widen its columns. Merge and Center Cells with Labels and Preserve Formatting left the dialog but stay in the model, so Excel files keep them.
- **Measured:** a 10,000-row file with formulas opens in about 0.8 s and recalculates in 98 ms; scrolling runs at p50 16.7 ms, p95 22 ms, max 34 ms.
- **Not settled:** PDF pages are pictures, so their text can't be selected. Cell Styles format cells directly. The ribbon scrolls rather than collapsing groups. Files were checked by parsing and re-importing; Excel itself was never tried. Format Painter's cursor, inserting a picture and the dark Conditional Formatting menu weren't checked in the browser.

## 2026-11-02 - Writer: finished for real reports, letters and CVs (branch feat/video-editor)

- **Built:** an audit of `FEATURES.md` (51 ticked, none open, the rest listed under Cut). Added Table Design and Layout tabs with Word's style catalogue, long tables that repeat their header rows, a Picture Format tab (size, crop, wrap, turn, outline), spell check with underlines and suggestions, AutoCorrect, AutoSave, captions, a cover page, File New templates (report, letter, CV, cover letter, minutes), opening and exporting text, Markdown, HTML and RTF, opening dropped files, stepping through existing tracked changes, selectable text in PDFs, and pending indicators on save, open, print and publish.
- **Key files:** `apps/web/src/apps/writer/FEATURES.md`, `features/docx/write/conformance.test.ts`, `features/print/pageCopy.ts`, `features/find/search.ts`.
- **Decisions:** view buttons that only offered Print Layout came off rather than staying dead. RTF, Markdown, HTML and text open but save as `.docx`, so nothing is silently lost by writing a poorer format. Recording new tracked changes, shapes and citations are cut, and the ribbon doesn't offer them.
- **Not settled:** nothing has been opened in real Word; `.docx` output is checked by parsing it, a conformance test and re-importing it. A table of contents stores its page numbers as text, with no PAGEREF fields. The Print button's native dialog wasn't clicked. Replace's keeping of capitals is unit-tested only. The OS checkpoints files every two minutes and on page hide, so a dev hot reload straight after a save can lose that file: this belongs to the shell, not Writer.
