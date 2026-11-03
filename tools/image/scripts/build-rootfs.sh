#!/usr/bin/env bash
# Assemble the Nimbus root filesystem from the Alpine x86 minirootfs.
#
# Usage: build-rootfs.sh <staging-dir> <agent-binary> <sudo-binary>
#
# Must run as root (it uses chroot and preserves file ownership).
#
# Environment:
#   ALPINE_BRANCH   Alpine release branch (default: 3.22)
#   ALPINE_MIRROR   Package mirror (default: https://dl-cdn.alpinelinux.org/alpine)
#   DEFAULT_USER    Login name of the default desktop user (default: dinujaya)
#   CACHE_DIR       Download cache (default: tools/image/.cache)
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
staging="${1:?usage: build-rootfs.sh <staging-dir> <agent-binary> <sudo-binary>}"
agent="${2:?usage: build-rootfs.sh <staging-dir> <agent-binary> <sudo-binary>}"
sudo_binary="${3:?usage: build-rootfs.sh <staging-dir> <agent-binary> <sudo-binary>}"
branch="${ALPINE_BRANCH:-3.22}"
mirror="${ALPINE_MIRROR:-https://dl-cdn.alpinelinux.org/alpine}"
user="${DEFAULT_USER:-dinujaya}"
cache="${CACHE_DIR:-$here/.cache}"

log() { printf '\033[1;32m[rootfs]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[rootfs]\033[0m %s\n' "$*" >&2; }

[[ $EUID -eq 0 ]] || { echo "build-rootfs.sh must run as root" >&2; exit 1; }

# --- 1. Download the minirootfs -------------------------------------------------
fetch_minirootfs() {
  mkdir -p "$cache"
  local existing
  existing="$(ls "$cache"/alpine-minirootfs-"$branch".*-x86.tar.gz 2>/dev/null | sort -V | tail -1 || true)"
  if [[ -n "$existing" ]]; then
    echo "$existing"
    return
  fi
  local base="$mirror/v$branch/releases/x86"
  local version
  if version="$(curl -fsSL "$base/latest-releases.yaml" 2>/dev/null |
    sed -n 's/^ *version: *//p' | head -1)" && [[ -n "$version" ]]; then
    log "downloading Alpine $version minirootfs" >&2
    curl -fsSL "$base/alpine-minirootfs-$version-x86.tar.gz" \
      -o "$cache/alpine-minirootfs-$version-x86.tar.gz"
    echo "$cache/alpine-minirootfs-$version-x86.tar.gz"
    return
  fi
  # The official Docker image sources publish the same tarballs.
  warn "Alpine mirror unreachable, using the docker-alpine repository" >&2
  local repo="$cache/docker-alpine"
  rm -rf "$repo"
  git clone --quiet --depth 1 --branch "v$branch" https://github.com/alpinelinux/docker-alpine "$repo"
  local tarball
  tarball="$(ls "$repo"/x86/alpine-minirootfs-*-x86.tar.gz | head -1)"
  cp "$tarball" "$cache/"
  echo "$cache/$(basename "$tarball")"
}

tarball="$(fetch_minirootfs)"
log "using $(basename "$tarball")"

rm -rf "$staging"
mkdir -p "$staging"
tar -C "$staging" -xzpf "$tarball"

# --- 2. Install packages inside a chroot -------------------------------------------
mounts=()
cleanup() {
  for ((i = ${#mounts[@]} - 1; i >= 0; i--)); do umount -l "${mounts[$i]}" 2>/dev/null || true; done
}
trap cleanup EXIT

mount -t proc proc "$staging/proc" && mounts+=("$staging/proc")
mount --bind /dev "$staging/dev" && mounts+=("$staging/dev")
cp -L /etc/resolv.conf "$staging/etc/resolv.conf"

printf '%s\n' "$mirror/v$branch/main" "$mirror/v$branch/community" >"$staging/etc/apk/repositories"

# nimbus-wm links against the image's X libraries, so it is built inside the
# image, with a compiler and headers that are removed again afterwards.
build_wm() {
  log "building nimbus-wm"
  rm -rf "$staging/tmp/nimbus-wm"
  cp -r "$here/wm" "$staging/tmp/nimbus-wm"
  chroot "$staging" /sbin/apk add --no-progress --virtual .nimbus-wm-build build-base libx11-dev libxfixes-dev >/dev/null
  chroot "$staging" /usr/bin/make -s -C /tmp/nimbus-wm OUT=/usr/local/bin/nimbus-wm
  chroot "$staging" /sbin/apk del --no-progress .nimbus-wm-build >/dev/null
  rm -rf "$staging/tmp/nimbus-wm"
}

# command-help names the package for a missing command, and tells package
# names apart, from these lists of the index's packages and the commands
# each installs. Where several install a command, the one named after it
# wins, then the shortest name (-compat and -bdr stand-ins last), then the
# newest (postgresql17-client over postgresql16-client).
index_lists() {
  local share="$staging/usr/local/share/nimbus"
  log "listing packages and their commands"
  mkdir -p "$share"
  for index in "$staging"/var/cache/apk/APKINDEX.*.tar.gz; do
    tar -xzOf "$index" APKINDEX
  done >"$staging/tmp/APKINDEX"
  awk '/^P:/ { print substr($0, 3) }' "$staging/tmp/APKINDEX" | LC_ALL=C sort -u >"$share/packages"
  awk '
    /^P:/ { package = substr($0, 3) }
    /^p:/ {
      count = split(substr($0, 3), provides, " ")
      for (i = 1; i <= count; i++) {
        if (provides[i] !~ /^cmd:/) continue
        command = substr(provides[i], 5)
        sub(/[=<>~].*/, "", command)
        print command, package
      }
    }' "$staging/tmp/APKINDEX" | LC_ALL=C sort -u | awk '
    function rank(command, package) {
      if (package == command) return 0
      return (package ~ /-compat$|-bdr|mbedtls|busybox|toybox|uutils/ ? 10000 : 1000) + length(package)
    }
    $1 != command { if (command != "") print command, best; command = $1; best = $2; score = rank($1, $2); next }
    { r = rank($1, $2); if (r <= score) { best = $2; score = r } }
    END { if (command != "") print command, best }' >"$share/commands"
  rm -f "$staging/tmp/APKINDEX"
}

mapfile -t packages < <(grep -v '^\s*#' "$here/packages.txt" | grep -v '^\s*$')
if chroot "$staging" /sbin/apk update >/dev/null 2>&1; then
  log "installing packages: ${packages[*]}"
  chroot "$staging" /sbin/apk add --no-progress "${packages[@]}"
  build_wm
  index_lists
else
  warn "package mirror unreachable: skipping ${packages[*]}"
fi

# --- 3. Nimbus configuration ------------------------------------------------------
log "applying overlay"
# Owned by root inside the image, whoever owns the checkout (a host uid of
# 1000 would otherwise make them the desktop user's).
cp -a --no-preserve=ownership "$here/overlay/." "$staging/"
install -m 0755 "$agent" "$staging/usr/sbin/nimbus-agent"
# setuid root: administrators (the wheel group) use it to install software.
install -o root -g root -m 4755 "$sudo_binary" "$staging/usr/bin/sudo"

printf 'nameserver 192.168.86.1\n' >"$staging/etc/resolv.conf"
# Point apk back at the public CDN for use inside the VM.
printf '%s\n' "https://dl-cdn.alpinelinux.org/alpine/v$branch/main" \
  "https://dl-cdn.alpinelinux.org/alpine/v$branch/community" >"$staging/etc/apk/repositories"

log "creating user '$user'"
chroot "$staging" /usr/sbin/adduser -D -g "Dinujaya" -s /bin/ash "$user"
chroot "$staging" /usr/sbin/addgroup "$user" wheel
for dir in Desktop Documents Downloads Music Pictures Videos; do
  mkdir -p "$staging/home/$user/$dir"
done
if [[ -d "$here/home" ]]; then
  cp -a "$here/home/." "$staging/home/$user/"
fi
chroot "$staging" /bin/chown -R "$user:$user" "/home/$user"
# Root logs in on the debug console without a password; the desktop user
# starts without one and can set it from System Settings.
chroot "$staging" /usr/bin/passwd -d root >/dev/null 2>&1
chroot "$staging" /usr/bin/passwd -d "$user" >/dev/null 2>&1

# --- 4. Clean up ---------------------------------------------------------------------
cleanup
mounts=()
rm -rf "$staging/var/cache/apk/"* "$staging/root/.ash_history"
log "root filesystem ready in $staging ($(du -sh "$staging" | cut -f1))"
