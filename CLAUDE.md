# Nimbus OS — agent guide

## Commits: small, one change each

The commit log is the project's record of how things were built, so it is
kept as a series of micro commits. Commit as you go, not in one lump at the
end: as soon as one self-contained step works (type check, lint and its
tests pass), commit it before starting the next.

### What goes in one commit

One logical change that someone could read, review or revert on its own.

- **Dependencies get their own `Build:` commit**, one package per commit,
  with `package.json` and `pnpm-lock.yaml` (plus any config the package
  needs, e.g. a Vitest alias). Commit it before the code that uses it.
- **Refactors come first, in their own `Refactor:` commit**, when a feature
  needs code moved or shared. The refactor must not change behaviour.
- **New building blocks and the code that wires them in can be separate
  commits**: e.g. a transport module with its tests, then the feature that
  uses it.
- **Tests go in the same commit as the code they test.** Don't commit tests
  on their own afterwards.
- **Bug fixes found along the way get their own `Bugfix:` commit**, never
  folded into an unrelated feature.
- **The changelog is its own `Chore:` commit** (`CHANGELOG.md`, Keep a
  Changelog format, under `[Unreleased]`), once a user-visible feature is in.
- Every commit should leave the app building and tests passing.

### Message format

Exactly one tag from: `Update`, `Bugfix`, `Style`, `Refactor`, `Build`,
`Delete`, `Chore`.

```
Tag: Short summary in the imperative, saying what the user or code gains

- What changed and where, one point per line
- Why, when it isn't obvious (a browser limit, a workaround, a follow-up it enables)
```

- `Update` is a new feature or behaviour, `Style` is visual-only, `Delete`
  removes a feature or files, `Chore` is changelog, docs and housekeeping.
- Summaries describe the effect, not the diff: "Open files and folders
  dropped on a Code window", not "Add onDrop handler to CodeApp".
- No trailing full stop in the summary. No `Co-Authored-By` or other
  AI attribution lines.
- Older history uses `feat(scope):` / `fix(scope):` — don't use those any more.

Examples from the log:

```
Build: Add vscode-jsonrpc to the web app
Refactor: Move dragged-path helpers into an import-free module
Update: Speak the Language Server Protocol over a machine process
Bugfix: Stop watching files when a Code window closes
Style: Paint Code windows in the desktop's light or dark while loading
Chore: Add Code to the changelog
```

### How to commit

1. Check `git status` and `git diff` first. The working tree often holds
   unrelated work in progress (other features, `intro/`, `work-tree.md`);
   leave it alone.
2. Stage by explicit path (`git add path/to/file`), never `git add -A` or
   `git add .`. When one file holds more than one change, stage only the
   relevant hunks (write a partial patch and `git apply --cached` it).
3. Commit, then confirm with `git log -1 --stat`.
4. Don't push unless asked.
