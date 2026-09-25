# Nimbus image tools

Everything needed to produce the Linux system that runs inside the browser.

```sh
sudo pnpm image:build            # full build (≈ 5 minutes on 4 cores)
sudo pnpm image:build --skip-kernel   # reuse out/bzImage
```

The build needs root because the root filesystem is assembled in a chroot.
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
- **Root filesystem** — `scripts/build-rootfs.sh` starts from the Alpine
  x86 minirootfs, installs `packages.txt` (when the mirror is reachable),
  applies `overlay/` and creates the desktop user.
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
