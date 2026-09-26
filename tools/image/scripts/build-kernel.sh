#!/usr/bin/env bash
# Build the Nimbus guest kernel (32-bit x86 bzImage) for the v86 emulator.
#
# Usage: build-kernel.sh <output-bzImage>
#
# Environment:
#   KERNEL_VERSION  Linux version to build (default: 6.12)
#   KERNEL_SRC      Use an existing source tree instead of downloading one
#   CACHE_DIR       Where sources are downloaded (default: tools/image/.cache)
#   JOBS            Parallel make jobs (default: number of CPUs)
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out="${1:?usage: build-kernel.sh <output-bzImage>}"
version="${KERNEL_VERSION:-6.12}"
cache="${CACHE_DIR:-$here/.cache}"
jobs="${JOBS:-$(nproc)}"

log() { printf '\033[1;34m[kernel]\033[0m %s\n' "$*"; }

fetch_source() {
  local dest="$cache/linux-$version"
  if [[ -f "$dest/Makefile" ]]; then
    echo "$dest"
    return
  fi
  mkdir -p "$cache"
  local major="${version%%.*}"
  local tarball="https://cdn.kernel.org/pub/linux/kernel/v${major}.x/linux-${version}.tar.xz"
  log "downloading $tarball" >&2
  if curl -fsSL "$tarball" -o "$cache/linux-$version.tar.xz"; then
    tar -C "$cache" -xJf "$cache/linux-$version.tar.xz"
    rm -f "$cache/linux-$version.tar.xz"
  else
    log "kernel.org unreachable, cloning the GitHub mirror instead" >&2
    git clone --quiet --depth 1 --branch "v$version" https://github.com/torvalds/linux "$dest"
  fi
  echo "$dest"
}

src="${KERNEL_SRC:-$(fetch_source)}"
build="$cache/kernel-build"
mkdir -p "$build"

# Apply kernel/patches/*.patch, skipping any the source tree already has.
for patch in "$here"/kernel/patches/*.patch; do
  [[ -f "$patch" ]] || continue
  if patch -d "$src" -p1 -R --dry-run --silent <"$patch" >/dev/null 2>&1; then
    continue
  fi
  log "applying $(basename "$patch")"
  patch -d "$src" -p1 --forward --silent <"$patch"
done

log "configuring Linux $version (tinyconfig + nimbus.config)"
make -C "$src" O="$build" ARCH=i386 tinyconfig >/dev/null
KCONFIG_CONFIG="$build/.config" "$src/scripts/kconfig/merge_config.sh" \
  -m -O "$build" "$build/.config" "$here/kernel/nimbus.config" >/dev/null
make -C "$src" O="$build" ARCH=i386 olddefconfig >/dev/null

# Report fragment options that did not survive dependency resolution.
missing=0
while IFS= read -r line; do
  [[ "$line" =~ ^CONFIG_([A-Z0-9_]+)=(.*)$ ]] || continue
  name="${BASH_REMATCH[1]}" want="${BASH_REMATCH[2]}"
  if [[ "$want" == "n" ]]; then
    grep -q "^CONFIG_${name}=y" "$build/.config" && { log "warning: CONFIG_$name still enabled"; missing=1; }
  else
    grep -q "^CONFIG_${name}=${want}$" "$build/.config" || { log "warning: CONFIG_$name=$want not applied"; missing=1; }
  fi
done <"$here/kernel/nimbus.config"
[[ $missing -eq 0 ]] || log "some options were adjusted by Kconfig (see warnings above)"

log "building bzImage with $jobs jobs"
make -C "$src" O="$build" ARCH=i386 -j"$jobs" bzImage >/dev/null
mkdir -p "$(dirname "$out")"
cp "$build/arch/x86/boot/bzImage" "$out"
log "wrote $out ($(du -h "$out" | cut -f1))"
