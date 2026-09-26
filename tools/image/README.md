# Nimbus image tools

Everything needed to produce the Linux system that runs inside the browser.

```sh
sudo pnpm image:build            # full build (≈ 5 minutes on 4 cores)
sudo pnpm image:build --skip-kernel   # reuse out/bzImage
pnpm image:build:docker          # the same, in a Linux container (macOS, Windows)
```

The build needs root because the root filesystem is assembled in a chroot.
On macOS and Windows, `pnpm image:build:docker` (`docker/build.sh`) runs it
in a privileged linux/amd64 container and takes the same options. The kernel
sources and staging root filesystem live in the `nimbus-image-cache` volume.
Output lands in `tools/image/out/` and is copied to
`apps/web/public/images/`.

## What gets built

| File                     | Purpose                                                      |
| ------------------------ | ------------------------------------------------------------ |
| `bios/*.bin`             | SeaBIOS and VGA BIOS for v86, pinned to a v86 commit         |
| `bzImage`                | Linux 6.12 built from `kernel/nimbus.config`                 |
| `rootfs.json`, `rootfs/` | The Alpine root filesystem in v86's 9p format                |
| `state.bin.zst`          | Machine snapshot taken right after boot, for instant startup |
| `manifest.json`          | Emulator options and file list read by the web client        |

## Pieces

- **Kernel** — `scripts/build-kernel.sh` applies `kernel/nimbus.config` on
  top of `tinyconfig`. Drivers are built in, so there is no initramfs.
  `kernel/patches/*.patch` are applied to the source first;
  `vmmouse-v86.patch` lets the psmouse VMware extension (the absolute
  pointer) run on v86, which has the VMware backdoor port but no
  hypervisor CPUID leaf.
- **Linux apps** — `overlay/usr/local/sbin/nimbus-display` starts Xorg
  (modesetting on bochs-drm, evdev input) and `nimbus-wm` when the first
  Linux app opens, resizes the screen to the page and gets or sets the X
  clipboard. The desktop runs it as root through the guest agent. There
  is no udev, so it finds the input devices itself and writes the X
  configuration to `/run/nimbus-display/`, next to `Xorg.log`. xterm is
  styled in `overlay/etc/X11/Xresources`.
- **Window manager** — `wm/` is `nimbus-wm`, which draws nothing: it
  places each X window where the desktop shows it in a Nimbus window,
  follows the desktop's stacking and focus, and reports windows, titles,
  icons, popups and cursors back as JSON lines. The desktop talks to it
  over `/tmp/.nimbus-wm` through `nimbus-wm attach`; `nimbus-wm.c` lists
  the protocol. `build-rootfs.sh` compiles it inside the image against
  its X libraries.
- **Root filesystem** — `scripts/build-rootfs.sh` starts from the Alpine
  x86 minirootfs, installs `packages.txt` (when the mirror is reachable),
  applies `overlay/` and creates the desktop user.
- **sudo** — `sudo/sudo.c` lets administrators (the `wheel` group, which
  the desktop user is in) run commands as root, asking for their password
  only when they have set one.
- **Command help** — `overlay/usr/local/libexec/nimbus/command-help`
  says what to use instead of commands from other systems (apt, dnf,
  pacman, systemctl, useradd, Windows' dir and more), translating their
  arguments, and names the package for any other missing command. Its
  parts are in `overlay/usr/local/lib/nimbus/command-help/`. Interactive
  shells run it through aliases and ash's `command_not_found_handle`
  (`overlay/etc/profile.d/nimbus-commands.sh`), and sudo runs it for
  commands it can't find; scripts never see it. `build-rootfs.sh` lists
  every package and the commands each installs from the package index;
  `overlay/usr/local/share/nimbus/package-names` maps other systems'
  package names.
- **Guest agent** — `agent/nimbus-agent.c` is the bridge between the desktop
  and Linux. It runs on `/dev/ttyS1` and provides terminals, command
  execution and system statistics. See the protocol description at the top
  of the source file.
- **Packing** — `scripts/pack-rootfs.mjs` writes the 9p index and
  content-addressed, zstd-compressed file blobs.
- **Snapshot** — `scripts/make-snapshot.mjs` boots the image in Node and
  saves the machine state once the agent is ready.

## Environment variables

| Variable         | Default                                  |
| ---------------- | ---------------------------------------- |
| `ALPINE_BRANCH`  | `3.22`                                   |
| `ALPINE_MIRROR`  | `https://dl-cdn.alpinelinux.org/alpine`  |
| `KERNEL_VERSION` | `6.12`                                   |
| `KERNEL_SRC`     | download from kernel.org / GitHub mirror |
| `DEFAULT_USER`   | `user`                                   |
| `MEMORY_MIB`     | `256`                                    |
| `JOBS`           | number of CPUs                           |

## Test package repository

`test-repo/make-test-repo.mjs` builds a tiny signed Alpine repository
(`nimbus-hello`, `nimbus-fortune` which depends on it, and a 6 MB
`nimbus-assets` for progress bars), so package installs can be tested
without internet access:

```sh
node tools/image/test-repo/make-test-repo.mjs tools/image/out/test-repo
python3 -m http.server 8090 --bind <host-ip> --directory tools/image/out
RELAY_ALLOW_PRIVATE=1 RELAY_HOSTS=repo.test=<host-ip> pnpm dev:relay
```

Then, in the guest as root:

```sh
cp nimbus-test.rsa.pub /etc/apk/keys/     # from the output directory
echo http://repo.test:8090/test-repo > /etc/apk/repositories
apk update && apk add nimbus-fortune
```

Use the host's network address rather than 127.0.0.1, which inside the
guest is the guest itself. The signing key is generated on first run and
kept in the output directory.
