# Build environment for the Nimbus image on hosts that are not x86-64 Linux
# (macOS, Windows, ARM machines). See tools/image/docker/build.sh.
FROM --platform=linux/amd64 node:22-bookworm

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    bc bison ca-certificates curl flex gcc gcc-multilib git libc6-dev libelf-dev make \
    patch perl xz-utils \
  && rm -rf /var/lib/apt/lists/*
