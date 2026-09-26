#!/usr/bin/env bash
# Build the Nimbus image inside a Linux container (Docker, OrbStack, Podman).
#
# Usage: tools/image/docker/build.sh [build.sh options]
#
# The image build needs x86-64 Linux with root, because it assembles the
# root filesystem in a chroot of 32-bit x86 programs. This runs it in a
# privileged linux/amd64 container instead, so it works on macOS (Apple
# Silicon included) and Windows. The kernel sources, kernel build and
# staging root filesystem live in a Docker volume (nimbus-image-cache),
# because a chroot needs a Linux file system; the results are written to
# tools/image/out/ and apps/web/public/images/ as usual.
#
# Requires `pnpm install` first (the snapshot step runs v86 from
# node_modules).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo="$(cd "$here/../.." && pwd)"
docker="${DOCKER:-docker}"
image="nimbus-image-builder"

"$docker" build --platform linux/amd64 -t "$image" "$here/docker"

tty=()
[[ -t 1 ]] && tty=(-t)
env_args=()
for name in ALPINE_BRANCH ALPINE_MIRROR KERNEL_VERSION KERNEL_SRC DEFAULT_USER MEMORY_MIB JOBS; do
  [[ -n "${!name:-}" ]] && env_args+=(-e "$name=${!name}")
done

exec "$docker" run --rm ${tty[@]+"${tty[@]}"} --privileged --platform linux/amd64 \
  -v "$repo:/src" -v nimbus-image-cache:/cache -e CACHE_DIR=/cache \
  ${env_args[@]+"${env_args[@]}"} -w /src "$image" bash tools/image/build.sh "$@"
