#!/usr/bin/env bash
# Download the SeaBIOS and VGA BIOS images used by v86.
#
# Usage: fetch-bios.sh <output-dir>
#
# The files are pinned to a v86 commit so builds are reproducible.
set -euo pipefail

out="${1:?usage: fetch-bios.sh <output-dir>}"
rev="${V86_BIOS_REV:-5f9a90f2be01243dd0ea4fe014cce12686cf3ced}"
base="https://raw.githubusercontent.com/copy/v86/$rev/bios"

mkdir -p "$out"
for file in seabios.bin vgabios.bin; do
  if [[ ! -s "$out/$file" ]]; then
    printf '\033[1;35m[bios]\033[0m downloading %s\n' "$file"
    curl -fsSL "$base/$file" -o "$out/$file"
  fi
done
