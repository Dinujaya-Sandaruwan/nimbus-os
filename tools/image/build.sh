#!/usr/bin/env bash
# Build everything the browser needs to run Nimbus OS:
#
#   bios/seabios.bin, bios/vgabios.bin   v86 firmware
#   bzImage                              the guest kernel
#   rootfs.json + rootfs/                the Alpine root filesystem for 9p
#   state.bin.zst                        a snapshot taken right after boot
#   manifest.json                        how the client should boot it all
#
# The result is copied to apps/web/public/images/ where Vite serves it.
#
# Usage: sudo tools/image/build.sh [--skip-kernel] [--skip-snapshot]
#
# Requires: bash, curl, git, make, gcc (with -m32 support or an Alpine
# chroot compiler), flex, bison, bc, libelf, perl, node >= 22.15 and root
# privileges for the chroot used to assemble the root filesystem.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
out="${OUT_DIR:-$here/out}"
cache="${CACHE_DIR:-$here/.cache}"
public="${PUBLIC_DIR:-$repo/apps/web/public/images}"
export CACHE_DIR="$cache"

skip_kernel=0
skip_snapshot=0
for arg in "$@"; do
  case "$arg" in
    --skip-kernel) skip_kernel=1 ;;
    --skip-snapshot) skip_snapshot=1 ;;
    -h | --help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 1 ;;
  esac
done

step() { printf '\n\033[1;37m==> %s\033[0m\n' "$*"; }

mkdir -p "$out" "$cache"

step "Firmware"
"$here/scripts/fetch-bios.sh" "$out/bios"

step "Kernel"
if [[ $skip_kernel -eq 1 && -f "$out/bzImage" ]]; then
  echo "reusing $out/bzImage"
else
  "$here/scripts/build-kernel.sh" "$out/bzImage"
fi

step "Guest agent and sudo"
make -s -C "$here/agent" OUT="$cache/nimbus-agent"
make -s -C "$here/sudo" OUT="$cache/sudo"

step "Root filesystem"
"$here/scripts/build-rootfs.sh" "$cache/rootfs" "$cache/nimbus-agent" "$cache/sudo"
cp "$cache/rootfs/etc/alpine-release" "$out/alpine-release"
# Blobs from earlier builds are kept on purpose: machines saved in users'
# browsers reference files by content hash, and must still find them after
# the image is rebuilt.
node "$here/scripts/pack-rootfs.mjs" "$cache/rootfs" "$out/rootfs.json" "$out/rootfs"

step "Manifest"
node "$here/scripts/write-manifest.mjs" "$out"

if [[ $skip_snapshot -eq 0 ]]; then
  step "Boot snapshot"
  node "$here/scripts/make-snapshot.mjs" "$out"
  node "$here/scripts/write-manifest.mjs" "$out" --with-state
fi

step "Install into the web client"
mkdir -p "$public"
cp -a "$out/." "$public/"
echo "images installed in $public"
