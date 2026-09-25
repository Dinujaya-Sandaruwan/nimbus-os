# Contributing to Nimbus OS

Thanks for helping! This document describes how the project is organised and
the conventions every change follows.

## Repository layout

| Path          | Contents                                                         |
| ------------- | ---------------------------------------------------------------- |
| `apps/web`    | The desktop shell and apps (React, TypeScript, Vite)             |
| `apps/relay`  | Node.js Wisp relay that gives the virtual machine network access |
| `tools/image` | Scripts that build the Alpine Linux image and boot snapshot      |
| `docs`        | Architecture notes and deployment guides                         |

## Getting started

```sh
pnpm install
pnpm dev          # start the web client on http://localhost:5173
```

Before opening a pull request run the same checks CI runs:

```sh
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Branches

`main` is always releasable. All work happens on short-lived branches that
are merged back with `git merge --no-ff` once tested:

- `feat/<topic>` — new functionality, e.g. `feat/dock-magnification`
- `fix/<topic>` — bug fixes, e.g. `fix/window-resize-jitter`
- `perf/`, `refactor/`, `style/`, `test/`, `docs/`, `chore/`, `ci/` — as the name says

Each completed stage of the roadmap is tagged with a semantic version
(`v0.1.0`, `v0.2.0`, …) and recorded in [CHANGELOG.md](./CHANGELOG.md).

## Commits

Commits are small and atomic: one logical change that leaves the project
building. Messages follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(dock): add hover magnification

Explain why the change is needed when it is not obvious from the diff.
```

Common types are `feat`, `fix`, `refactor`, `style`, `perf`, `test`, `docs`,
`build`, `ci` and `chore`. Use the affected area as the scope (`dock`,
`window`, `vm`, `finder`, `relay`, …).
