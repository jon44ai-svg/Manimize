# Git hooks

Enable once per clone/worktree:

```sh
git config core.hooksPath .githooks
```

- `pre-commit` — oxfmt check + oxlint on staged files, knip report-only
  (when installed), fast vitest when package `dist/` exists.
- `pre-push` — `bun run check && bun run test && bun run build` (the CI gate).

Bypass a single run with `SKIP_HOOKS=1`. Hooks warn-and-skip checks whose
binaries are not installed yet (`bun install` first).
