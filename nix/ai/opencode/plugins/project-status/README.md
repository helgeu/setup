# project-status

OpenCode V2 TUI plugin. Shows a compact project status in the sidebar (slot `sidebar.content`).

Header: `Status · HH:MM`. Below it, one bar per open epic (priority below 4) with
`started/done/total`, then `today: N merged` once. Each section is hidden when empty:

1. Agents running: busy child sessions of the current session.
2. Waiting on you: `bd list --label owner --status open --json`.
3. In progress: `bd list --status in_progress --json`.
4. PRs: `gh pr list --json number,title,statusCheckRollup` with ✓ / ✗ / …
5. Next: first 3 of `bd ready --json`.

The plugin refreshes every 60 s (one refresh at a time) and when the session changes. The agent list is reactive and does not wait for the poll. It runs `bd` and `gh` in the project
directory with a 5 s timeout. If a tool is missing, fails, or the directory has no `.beads`, the
section is skipped silently.

## Files

- `runtime/tui.tsx`: slot and process calls (thin shell).
- `runtime/status.ts`: pure parsing and formatting functions.
- `status.test.ts`, `fixtures/`: tests with sample `bd` and `gh` JSON.

## Test

    node --experimental-strip-types --test ai/opencode/plugins/project-status/status.test.ts

## Loading

`ai/opencode/default.nix` links the `runtime/` directory to
`~/.config/opencode/plugins/project-status/`. OpenCode discovers it there. No `cli.json` entry is needed.

## Limits

- `bd` and `gh` run through the PATH that OpenCode starts with. If PATH is minimal, the sections stay
  empty. The plugin logs the first failure once per session with `console.warn`.
- `solid-js` is expected from the OpenCode host (runtime plugin support; not yet verified in a live TUI). Do not add a second copy to
  `package.json`: two copies would break reactivity.
