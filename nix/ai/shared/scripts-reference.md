# Helper scripts reference

Task-oriented map of the custom helper scripts on this machine so the agent
reaches for an existing tool instead of hand-rolling `az`/`jq`/`git`.

Source of truth: `~/git/github/setup/nix/bin` (bash/python, symlinked into
`~/bin`) and `~/git/github/setup/nix/ai/claude/ado` (PowerShell, symlinked into
`~/.claude/ado`). Never edit the `~/bin` or `~/.claude` copies — edit the nix
source and rebuild.

> **ADO: prefer these scripts over hand-rolled `az`.** They bake in the auth
> preflight (`connectionData` check + `az login` retry — a token that *mints*
> can still be rejected by the org) and correct output handling. Only drop to
> raw `az` when no script fits, and first follow the auth preflight + jq gotchas
> in `~/.claude/ado-cli-reference.md` (never `az … 2>&1 | jq`; `az rest` needs
> `--resource`).

## Pick a script by task

| I want to… | Use | Notes |
| --- | --- | --- |
| Get a **working** ADO session for an org (fixes the 401/stale-token mess) | `ado-login -o <org>` | Clears the stale token cache and logs in with the **ADO resource scope** (a plain `az login` yields a token the org rejects). Idempotent: does nothing if already valid. `--check` to test only. The toolkit scripts call this automatically on auth failure. |
| List **all** active PRs for the repo I'm standing in (any author) | `find-prs` | Derives org/project/repo from the current git `origin`. Must be run inside a clone. |
| Fan out an AI review across every active PR in the current repo | `find-prs --review` | One `pr-review` per PR, each in its own tmux window. |
| List **my** open PRs across **all** projects in an org | `azprs <org>` | e.g. `azprs urholm`. Not repo-bound; spans the whole org. |
| AI-review a single PR by id (produces JSON findings, posts nothing) | `pr-review <id> [org]` | Isolated worktree + clean install, then the opencode `pr-review` agent. |
| Publish reviewed findings to the PR | `pr-review-post <findings.json>` | Reads the JSON `pr-review` wrote; supports `--dry-run` / `--yes`. |
| Export every PR in a project/org to CSV | `ado-prs-export --organization <org> [--project <p>]` | Auth via `az` login or `--pat`. `--since YYYY-MM-DD` (default Oct 1 last year); omit `--project` for the whole org. Writes `ado_prs.csv`. |
| Build a per-person weekly PR chart workbook | `ado-prs-chart --input ado_prs.csv` | Excel workbook: summary + one column-chart sheet per person (avg + 4-week moving avg). Feed it an `ado-prs-export` CSV. |
| Export Bug work items to CSV (DORA Reliability feeder) | `ado-bugs-export --organization <org> --project <p> [--area-path <path>] [--severity <s>]` | REST WIQL (not `az boards query`, which returns empty on some orgs). `--area-path` scopes to a product area (bugs are filed per area, not per repo). Writes `ado_bugs.csv` with `created_at`/`resolved_at`/`state`/`severity`. Feeds `ado-dora --reliability-area-path`. |
| Check the analyzer findings on the lines my PR changes (.NET, fast, offline) | `pr-analyzers <repo-dir> <target-branch> [project...]` | e.g. `pr-analyzers . main`. Builds the changed projects with a SARIF log and prints Roslyn + SonarAnalyzer diagnostics of **all** severities on changed lines. SonarCloud imports all of them (`external_roslyn`); `dotnet build -warnaserror` does not show suggestion/info. Exit 0 clean, 1 findings, 2 build error. See ".NET pre-push checks". |
| Run the real SonarCloud scan locally before push (.NET repos) | `sonar-scan [-C <dir>]` | Key/org from `origin`. Token from `$SONAR_TOKEN` or keychain service `sonarcloud-token`. Uploads a branch analysis. See ".NET pre-push checks". |
| Choose an opencode model + reasoning variant interactively | `pr-model-select` | Shared chooser used by `find-prs`/`pr-review`; rarely called directly. |
| List open work items assigned to me (or someone) | `ado-my-items -o <org> -p <project>` | `-o`/`-p` **required** (no default); assignee defaults `@me`. `-a -f`. |
| Create child Tasks under user stories from a JSON plan | `ado-create-tasks <tasks.json>` | Idempotent (skips existing titles); `--dry-run` / `--yes`. |
| Approve a pipeline ManualValidation gate (promote dev→test/qa/prod) | `ado-approve-deploy -o <org> -p <project> --build <id> --stage test` | Resumes a paused `ManualValidation@0` stage. `-o -p --build` all **required** (no defaults; never picks a run for you). `--list`, `--reject`, `--dry-run`. Deploy approvals are deliberate — ask if the build/stage isn't explicit. |
| Classify **one** build's failure kind (timeline + failing-task log) | `ado-build-classify -o <org> -p <project> <buildId>` | The atom of the failure toolkit. Emits one JSON record `{category, failures[], url, …}`. Category = `ok`/`cancelled`/`infra/agent`/`timeout`/`security-gate`/`dependency`/`compile/build`/`test-failure`/`analyzer/lint`/`auth/secret`/`unknown`. Reuses `$ADO_TOKEN` if set. Use this instead of hand-rolling build/timeline/log `az` calls. |
| List (and optionally classify) builds of **one** pipeline in a window | `ado-builds-by-pipeline -o <org> -p <project> --pipeline-id <id> [--days 14\|--weeks N\|--since YYYY-MM-DD]` | Lists completed runs for one definition. `--classify` runs the atom per run → JSON array (mints one token for all). `--failed-only`, `-f table\|json`. |
| Scan **all** pipelines + classify failures + write a report | `ado-builds-scan -o <org> -p <project> [--days 14\|--weeks N\|--since YYYY-MM-DD]` | Enumerates every build pipeline, classifies every run, writes `pipeline-failures.{md,csv,json}` to `--output-dir` (pass rate, per-category, per-pipeline, top failing tasks). `--name-filter`, `--pipeline-ids`. This is the "which builds are failing and why" one-shot. |
| Classify **one** classic-release environment deployment | `ado-releases-by-definition … --definition-id <id> --classify --deep` | Release counterpart of `ado-build-classify` (vsrm host). For a one-off use the **parent layer** `ado-releases-by-definition` (or `ado-releases-scan`); it feeds the atom. **Do NOT run the `ado-release-classify` atom standalone** — it classifies from the `--status`/`--op`/`--env-name` flags its parent pipes in (Unix-style composition), not by self-fetching them, so bare with only `--release-id`/`--env-id` it returns `unknown`. `--deep` digs the failing task log. |
| Scan **all** classic Release pipelines + classify + report | `ado-releases-scan -o <org> -p <project> [--days 14\|--weeks N\|--since YYYY-MM-DD]` | Covers the classic **Release** pipelines that `ado-builds-scan` does NOT (separate API). Writes `release-failures.{md,csv,json}` (per environment deployment). `ado-releases-by-definition --definition-id <id>` is the one-pipeline layer. `--deep`, `--name-filter`, `--definition-ids`. |
| Retire (disable+hide) a repo and archive the pipelines it orphans | `ado-retire-repo -o <org> -p <project> -r <repo> [--apply] [--delete]` | Dry-run plan by default. Disables the repo (reversible; **never deleted**) and disables+moves its bound build pipelines & releases into `\Retired\<repo>`. `-o -p -r` required; `--apply` to execute, `--delete` to remove instead of archive. |
| Draft (or send) a formatted HTML email in Outlook | `outlook-draft -s <subj> -t <to> [-c <cc>] --html <file>` | macOS only. Recipients comma/semicolon-sep, bare or `Name <addr>`. Body from `--html <file>` or `--stdin`. Opens a draft by default; `--send` to send. `--dry-run` to preview. |
| Create a meeting invite (calendar event + attendees) in Outlook | `outlook-meeting -s <subj> -a <attendee> --start "YYYY-MM-DD HH:MM" [--duration 30] [--location <x>] --agenda <file>` | macOS only. `-a`/`--optional` repeatable, comma/semicolon-sep, bare or `Name <addr>`. Agenda from `--agenda <file>` (plain text, HTML-escaped, newlines → `<br>`), `--html <file>` (raw HTML), or `--stdin`. Default start tomorrow 09:00; opens a draft event to review + Send. `--dry-run` to preview. |
| Run opencode against a local Ollama model | `oc [model]` | `oc` = qwen3.6, `oc coder` = qwen3-coder:30b; extra args pass through. |
| Check prose (English or Norwegian) with Vale | `vale-check [--lang en\|nb] [--vocab DIR] [--full] <files/dirs>` | Microsoft + Formatting for English, NB spelling (Hunspell nb_NO) + Formatting for Norwegian. Adds project vocabularies from `<repo>/.vale/vocabularies` or `--vocab`. A repo `.vale.ini` wins (`--global` ignores it). See "Prose checks" below. |
| Check commit messages with Vale (Conventional Commits) | `vale-commit [REV\|RANGE\|-]...` | Default HEAD. `origin/main..HEAD` checks a range; `-` reads stdin (draft or PR description). Commits + Conventional + WhatWhy (subject = what, body = why, work item in a footer) + 72-char header. Skips merges, reverts, fixup!/squash!/amend!. Exit 1 on warning or error alerts; 2 when vale fails. No hook; run it on demand. |
| Recap activity for a standup (done / next / blockers) | `standup [today\|yesterday\|week\|--days N] [--json]` | Reads every opencode session store (V2 + legacy V1, see "opencode session stores"). Pairs with the `standup` skill for ADO cross-ref. |
| Find an opencode session by any text (title, messages, tool I/O) | `oc-session-search <text> [-n N] [--json]` | **Use this to find "the session that did X".** Searches V2 + legacy V1 stores. Never hand-roll `sqlite3` against one DB/table. Resume a hit with `opencode -s <id>`. |
| Close stale opencode session todos whose PR/WI is done in ADO | `reconcile-todos [--apply]` | Dry-run by default. Closes a session's open todos iff every PR/WI its title references is terminal (PR completed/abandoned, WI Closed/Removed/Resolved/Ready for Production); keeps active PRs/open WIs; ignores bare numbers. `-o -p --db --json`. |
| Repair opencode sessions broken by non-time-sortable message ids | `opencode-fix-message-ids [--all\|-s <id>] [--dry-run]` | V1 store only. Fixes the "conversation must end with a user message" prefill loop + out-of-order display (upstream anomalyco/opencode#38791). Renumbers messages by `time_created`; backs up first. |
| Create one ADO work item (optionally parent-linked) | `New-AdoWorkItem.ps1` | `-Config <org>-<project> -Type -Title [-ParentId -Tags]`. |
| Seed an Epic/Feature hierarchy from a backlog JSON | `Import-AdoBacklog.ps1` | Idempotent; `-Backlog file.json [-WhatIf]`. |
| Pull the live board to `backlog.json` + `Backlog.md` | `Export-AdoBacklog.ps1` | ADO is master; generated files, never hand-edit. |
| Apply backlog ordering (StackRank) from a backlog file | `Set-AdoBacklogOrder.ps1` | File order = backlog order (top of file = top of backlog). |

## Details

### PR tooling (`~/bin`, bash)

- **`find-prs`** — active PRs for the current repo (auto-detected from `origin`;
  supports dev.azure.com, ssh v3, and `*.visualstudio.com`). Formats:
  `--format links|markdown|plain|json`. `-C <dir>` to target another clone
  without `cd`. `--review [-m <model>] [--variant <v>]` spawns one `pr-review`
  tmux window per PR. Skips drafts. Auto-runs `az login` if the token is stale.
- **`azprs <org> [creator]`** — *my* active PRs across *every* project in an org
  (creator defaults to the `az` signed-in user). Output format via `-f/--format`
  (`links|markdown|plain|json`) or `AZPRS_FORMAT`; creator via `-c/--creator` or a
  second bare arg. Unknown flags now error instead of being swallowed as the
  creator. Use this for "check all my PRs", not `find-prs` (which is single-repo).
- **`pr-review <id> [org] [-m <model>] [--variant <v>] [--keep]`** — maps a PR
  id to its local clone under `~/ado` (override with `PR_REVIEW_REPO_ROOTS`),
  checks the source branch out in a fresh **isolated worktree** (never touches
  your tree/branches), installs deps, runs the opencode `pr-review` agent, and
  writes `~/.claude/pr-review/PR-<id>-findings.json`. Posts nothing.
- **`pr-review-post <findings.json> [--dry-run] [--yes]`** — posts findings with
  `post != false` as anchored PR threads (or replies). Review/edit the JSON
  first. `--dry-run` prints payloads.
- **`pr-model-select`** — interactive model+variant chooser (github-copilot
  opus/gpt, enumerated live from `opencode models`). Prints `<model>\t<variant>`
  on stdout; menus/logs go to stderr. Mostly an internal helper.
- **`oc [model] [opencode args…]`** — opencode against local Ollama. Aliases:
  `oc`/`oc general` → qwen3.6, `oc coder` → qwen3-coder:30b. Requires
  `ollama serve` reachable on :11434.

### .NET pre-push checks (`~/bin`, bash)

Run `pr-analyzers` first (fast, offline). Run `sonar-scan` when you need the
server-side rules (Security Hotspots, quality gate, coverage). Background and
gotchas: `~/.claude/dotnet-reference.md` → "SonarCloud / analyzer parity locally".

- **`pr-analyzers <repo-dir> <target-branch> [project...]`** — fetches
  `origin/<target>` and diffs the working tree (uncommitted tracked changes
  included) against the merge base. Builds each changed project (or the given
  projects) with a per-project SARIF 2.1 log, `EnforceCodeStyleInBuild=true`
  and warnings not fatal. Adds `SonarAnalyzer.CSharp` for the run when a project
  does not reference it (nothing to commit). Prints the diagnostics whose range
  touches a changed line. Env: `CONFIG`, `KEEP_SARIF=1`, `SONAR_ANALYZER=0`,
  `SONAR_ANALYZER_VERSION`.
- **`sonar-scan [-C <dir>]`** — full `dotnet-sonarscanner` begin → build → test
  with coverage → end, uploaded as a branch analysis. Token: `$SONAR_TOKEN`, else
  the macOS keychain (`security add-generic-password -U -s sonarcloud-token -a "$USER" -w '<token>'`).
  Scanner: the repo tool manifest, else a global tool, else an automatic install
  into `~/.cache/sonar-scan/tools`. Per-repo overrides in `.sonar-scan.conf`.
  The exit code is the result of the build, tests and scan.

### opencode session stores (read this before you query session data)

opencode keeps session data in more than one SQLite store under
`~/.local/share/opencode/`:

| Store | Tables | Contents |
| --- | --- | --- |
| V2: `opencode.db` | `session_v2`, `session_message` (tool calls are inside assistant `data.content[]`), `todo` | All sessions since the V2 switch (late Oct 2026). |
| V1 (legacy): `opencode-stable.db`, plus old rows in `opencode.db` | `session`, `message`, `part`, `todo` | Sessions before the switch. Gets no new sessions after 2 Nov 2026. |

- A query against one store or one table set misses sessions without any error.
- Do not trust file names to tell you the schema. Probe the tables.
- `opencode db path` does not exist in V2.
- opencode exports a **relative** `OPENCODE_DB` into its shells. Ignore it unless it is absolute.
- Use the shared reader `~/bin/oc_sessions.py` (V2 rows win over V1 rows with
  the same id). `standup`, `opencode-cost`, `oc-error-scan`, `oc-error-reduce`,
  `reconcile-todos` and `oc-session-search` all use it. To find a session, run
  `oc-session-search <text>`.

### opencode maintenance (`~/bin`, bash)

- **`opencode-fix-message-ids [--all | -s <id>…] [--dry-run] [--no-backup] [--keep-empty] [--yes]`**
  — repairs sessions hit by upstream bug
  [anomalyco/opencode#38791](https://github.com/anomalyco/opencode/issues/38791):
  opencode picks the "last" message by comparing message ids as plain strings,
  which only works while ids sort chronologically. When they don't — an imported
  session, or opencode's own id prefix rolling from the high `f/e/d` range down
  to `0…` on an upgrade — the run loop never exits and the provider 400s with
  *"This model does not support assistant message prefill. The conversation must
  end with a user message"*; the TUI also renders out of order. With no args it
  only **detects** and lists broken sessions (id order ≠ `time_created` order).
  `--all`/`-s` renumbers each session's messages into `time_created` order
  (remapping `part.message_id`, `parentID`, `session.revert`) and drops empty
  errored assistant turns. Full `.backup` first, one transaction,
  `foreign_key_check` + `quick_check`. Data-side mirror of the upstream
  "order by time.created" fix (PR #38798). V1 store only: V2 orders messages by
  an explicit `seq` column, so the bug cannot occur there.

### Email (`~/bin`, bash — macOS only)

- **`outlook-draft -s <subject> -t <to> [-c <cc>] [-b <bcc>] (--html <file> | --stdin) [--send] [--dry-run]`**
  — creates a rich **HTML** email in Microsoft Outlook via AppleScript. The body
  is passed through a temp file (read by AppleScript as UTF-8), so there is no
  escaping/quoting hell and full HTML (tables, links, styling) renders. To/Cc/Bcc
  accept comma- **or** semicolon-separated lists, each a bare `user@host` or a
  display form `Full Name <user@host>` (the name is preserved). Opens an editable
  **draft** by default; `--send` sends immediately; `--dry-run` prints the parsed
  recipients + generated AppleScript without touching Outlook. Requires classic
  Outlook (AppleScript-scriptable); "New Outlook" may show raw HTML instead.

- **`outlook-meeting -s <subject> -a <attendee> [--optional <a>] [--start "YYYY-MM-DD HH:MM"] [--duration <min>] [--location <x>] (--agenda <file> | --html <file> | --stdin) [--dry-run]`**
  — creates a **meeting invite** (a `calendar event` with required/optional
  attendees) in Microsoft Outlook via AppleScript and opens it as a draft to
  review + Send. The agenda/body is passed through a temp file (UTF-8), and dates
  are built from components (no locale-dependent AppleScript date parsing). A
  plain `--agenda` is HTML-escaped and its newlines become `<br>` (Outlook
  calendar `content` is HTML); `--html` passes a raw HTML file through untouched.
  `-a` (required) and `--optional` are repeatable and accept comma-/semicolon-separated
  lists, each a bare `user@host` or `Full Name <user@host>`. Start defaults to
  tomorrow 09:00 local; `--duration` defaults to 30 min. `--dry-run` prints the
  parsed attendees + generated AppleScript without touching Outlook. Requires
  classic Outlook (AppleScript-scriptable).

### Prose checks (`~/bin`, bash)

- **`vale-check [--lang en|nb|auto] [--vocab DIR] [--full] [--global] <files/dirs>`**
  — runs Vale with the global base configuration from `nix/vale`, linked to
  `~/.config/vale`. English files get `Vale`, `Microsoft` and `Formatting`
  (Contractions and Quotes are off: full forms, logical quotes). Norwegian files
  get `Formatting` and `NB` (Hunspell `nb_NO`, downloaded by nix because it is
  GPL). `--lang auto` treats a path with a `no/` or `nb/` folder, or a
  `.no.md`/`.nb.md` name, as Norwegian. Prints a summary per rule and file;
  `--full` prints every alert. Exit 1 on error-level alerts.
- **Vocabularies are not in the setup repo.** `vale-check` adds them from
  `<repo root>/.vale/vocabularies` and from `--vocab DIR` / `VALE_CHECK_VOCAB`.
  Folder names decide the language: `<Name>-en`, `<Name>-nb`, or `<Name>` for
  both. No `IMDi-en` list exists yet (2026-11). The Norwegian `IMDi-nb` list
  is only on unmerged wiki branches: `docs/vale-vocabulary`
  (`.vale/vocabularies/IMDi-nb`) and `docs/vale-setup`
  (`.vale/styles/config/vocabularies/IMDi-nb`) in
  `~/ado/Bosettingsprosjekt.wiki`.
- **`vale-commit [REV|RANGE|-]...`** — checks commit messages with the
  `Commits` package (jdkato/commits v0.2.0, pinned in `nix/vale`) and
  `nix/vale/vale-commit.ini`: `Commits` (imperative mood, blank line after the
  subject, no edge whitespace) and `Conventional` (Conventional Commits 1.0.0),
  plus `Commitlint.HeaderLength` at 72, and the `WhatWhy` style
  (`nix/vale/styles/WhatWhy`, tests in `nix/vale/tests/test-commit-rules.sh`).
  `WhatWhy` gives errors for a reason in the subject (`because`, `so that`,
  `to avoid` …), a vague subject (`PR fixes`, `fix bug`, `updates`), a
  `fix`/`feat`/`perf` commit with no body, and a work item reference that is
  not a valid footer (`Related to #1` in the body, `Closes #1`). It gives
  warnings for code names in the subject, a body that retells the diff, and a
  body over 2 paragraphs or 60 words. It gives a suggestion when the body has
  no reason word. Reads `git log --format=%B`, so Git has
  already removed comment lines (our `core.commentChar` is `;`, which the
  Commit View does not know). Spelling is off: without a domain vocabulary it
  flags about 2 Norwegian domain words per commit body. Not wired into a hook.
- **Gotcha:** keep English and Norwegian lists apart. Vale also enforces the
  exact case of every accepted term, so an English word such as `The` in an
  English-text list makes `Vale.Terms` flag every "the".
- Do not use Vale alone as a Norwegian spell check. It misses real typos (see
  `vale-readability-reference.md`).

### PR analytics (`~/bin`, python)

Two-step pipeline for "PRs per person" charts. Export once, then chart. Both
run under the nix-provided `python3` (which bundles `xlsxwriter`).

- **`ado-prs-export --organization <org> [--project <p>] [--since YYYY-MM-DD] [--output ado_prs.csv] [--pat <pat>] [--verbose]`**
  — walks every Git repo in a project (or every repo in the whole org when
  `--project` is omitted) and dumps all PRs (any status) to CSV: date, author,
  repo, title, branches, url, etc. Auth via `az` login (default) or a PAT
  (`--pat` / `AZURE_DEVOPS_EXT_PAT` / `ADO_PAT`). `--since` defaults to Oct 1 of
  last year. Skips repos it can't read (403/404).
- **`ado-prs-chart [--input ado_prs.csv] [--output ado_prs_weekly.xlsx]`** —
  turns an export CSV into an Excel workbook: a **Weekly Summary** matrix (per
  person: total, avg/week, week-by-week), **one sheet per person** with a
  column chart of PRs/week combined with average + 4-week-moving-average lines,
  and a **Raw PRs** sheet. Buckets by ISO week off the `date` column.

### DORA metrics (`~/bin`, python)

Full DORA set for a project. `ado-dora` is a thin orchestrator over the feeders;
run it for one combined report, or run the feeders directly for the raw CSVs.

- **`ado-dora --organization <org> --project <p> [--since YYYY-MM-DD] [--target-branch main] [--prod-env prod] [--reliability-area-path <path>] [--reliability-severity <s>] [--output-dir .] [--skip-prs] [--skip-deploys]`**
  — combines all five metrics into `dora-summary.json` + `dora-summary.md`:
  Lead Time (PR merge proxy), Deployment Frequency, Change Failure Rate, MTTR
  (via the feeders below), and **Reliability** (ADO-bug proxy) when
  `--reliability-area-path` is given. Each value is labelled proxy vs real.
- **`ado-deploy-metrics ...`** — walks pipeline timelines, derives Deployment
  Frequency / CFR / MTTR per environment. Stage detection is name-based
  (`--include-pattern` / `--exclude-pattern` / `--env-pattern`).
- **`ado-bugs-export --organization <org> --project <p> [--area-path <path>] [--severity <s>] [--since YYYY-MM-DD]`**
  — Reliability feeder. REST WIQL (not `az boards query`, which returns empty on
  some org/process configs). Bugs are filed per **area path** (product area), not
  per repo, so scope with `--area-path`. Writes `ado_bugs.csv`.
- **`ado-dora-chart [--deployments ado_deployments.csv] [--prs ado_prs.csv] [--bugs ado_bugs.csv] [--output dora_trends.xlsx]`**
  — Excel workbook of weekly trends: deploys/week per env, prod deploys + CFR,
  lead-time median, and a **Reliability** sheet (new bugs + open backlog/week).

Keep targeting out of committed code (public repo). Use the placeholder template
`nix/bin/dora.example.env`; copy it to the gitignored `nix/bin/dora.local.env`,
fill in real org/project/area-path there, `source` it, and pass the vars to
`ado-dora`. Not in prod yet? Point `--prod-env` at the most prod-like env (e.g.
`qa`).

### ADO authentication

- **`ado-login -o <org>` (bash)** — the single source of truth for getting a
  *working* Azure DevOps session, encapsulating two hard-won gotchas so no other
  script (or you) needs to know them:
  1. **Stale token cache.** `az` happily keeps minting tokens from a stale cache
     that the org then rejects with `401` / an HTML sign-in page. A plain
     `az login` does **not** fix it — you must `az account clear` + `az logout`
     **first**. `ado-login` does this automatically.
  2. **Wrong token scope.** A default `az login` yields a token **without** the
     conditional-access/MFA claims the org demands, so ADO 401s it. `ado-login`
     logs in with `--scope <ADO-resource>/.default`, which triggers the right CA
     policy and produces a token the org accepts.
  It preflights by minting a token and hitting `connectionData` **over curl**
  (not `az rest`, which returns the sign-in page even when curl works — a false
  negative). Idempotent: a no-op if the session is already valid. `--check` tests
  only; `<org>-<project>` config name resolves org + `azureConfigDir`;
  `--config-dir` isolates identities. The pipeline toolkit calls it on auth
  failure, so `ado-builds-scan` "just works" even from a cold/revoked session.

### Pipeline failure analysis

Composable toolkit — reach for these instead of regenerating build/timeline/log
`az` calls every time you need to know why a pipeline is red. Three layers; the
atom owns the classification rules, the others reuse it. All take `-o`/`-p`
**required, no default**. Each mints one ADO token (with the `connectionData`
preflight) and exports `$ADO_TOKEN`, so a parent passes its token down to every
child — one auth for a whole scan. On auth failure they self-heal via `ado-login`.

- **`ado-build-classify -o <org> -p <project> <buildId>` (bash)** — the atom.
  Fetches the build, walks its timeline, finds the failing task(s), downloads the
  **tail** of each failing task's log (`--tail N`, default 120), and rule-classifies
  into one `category`. Succeeded → `ok`; cancelled → `cancelled`. Emits one JSON
  object: `{buildId, pipeline, pipelineId, result, category, failures:[{stage,
  task, category, logUrl, snippet}], url, …}`. It inspects `failed`,
  `succeededWithIssues` and `canceled` timeline records (so `partiallySucceeded`
  runs classify too), with the task log tail or the timeline `issues[]` message as
  the snippet. Categories (first rule wins): `cancelled` (incl. approval gates),
  `infra/agent`, `timeout`, `security-gate` (Trivy/CVE/npm-audit), `deploy/runtime`
  (container crash-loop / revision / traffic-shift), `test-failure`, `dependency`
  (pnpm/npm/NuGet restore+feed), `publish/release`, `compile/build` (CS/TS/MSB),
  `analyzer/lint` (Sonar/Roslynator/ESLint), `auth/secret` (401/403/AADSTS),
  `script/exit` (generic non-zero step), `unknown` (snippet kept for triage).
- **`ado-builds-by-pipeline -o <org> -p <project> --pipeline-id <id> [date-pred]` (bash)**
  — lists completed runs of one definition in a window. Date predicate (pick one,
  default `--days 14`): `--days N` / `--weeks N` / `--since YYYY-MM-DD`.
  `--failed-only` drops successes. `--classify` runs the atom per run and emits a
  JSON array (reusing one token). Plain mode: `-f table|json`.
- **`ado-builds-scan -o <org> -p <project> [date-pred]` (bash)** — the "get all".
  Enumerates every build pipeline (`--name-filter REGEX` / `--pipeline-ids CSV`
  to scope), calls `ado-builds-by-pipeline --classify` per pipeline, and writes to
  `--output-dir` (default cwd): `pipeline-failures.json` (every run, classified),
  `pipeline-failures.csv` (one row per run), and `pipeline-failures.md` (pass
  rate, failures by category, by pipeline, top failing tasks, failed-run table
  with links). This is the one-shot "which builds are failing and what's the
  common theme" report.

#### Classic releases (separate host)

`ado-builds-*` cover **build** pipelines only (YAML multi-stage + classic build).
Classic **Release** pipelines live on the `vsrm.dev.azure.com` host under a
different API and are invisible to the build toolkit. The release toolkit mirrors
it, with the **environment deployment** as the unit (a release deploys to several
environments; each attempt has its own `deploymentStatus`).

- **`ado-release-classify … --status <s> --op <o> --env-name <n>` (bash)** — the release
  atom. **Not a standalone tool** — it is composed, Unix-style, by a parent layer
  (`ado-releases-by-definition` / `ado-releases-scan`) that reads the deployments
  list and pipes each deployment's fields in as flags (`--status`, `--op`,
  `--env-name`, `--release-name`, `--pipeline`, `--url`). It does **not** self-fetch
  those from `--release-id`/`--env-id`, so run bare it classifies `unknown`. Given
  the flags it classifies one environment deployment from `operationStatus`
  (Rejected/Canceled → `cancelled`, PhaseFailed → `deploy/runtime`), the
  **environment-name heuristic** (`Test*`/`Execute…pipeline` → `test-failure`,
  `Deploy*`/`Migrate*` → `deploy/runtime`), and — with `--deep` — the failing
  task's log (agentless phases have no task log, so `--deep` is best-effort). Same
  category vocabulary as the build atom. For a single release, call the parent
  layer below, not this directly.
- **`ado-releases-by-definition … --definition-id <id> [date-pred]` (bash)** — lists
  deployments of one release pipeline via the `release/deployments` API; `--classify`
  runs the atom per non-succeeded deployment. `--failed-only`, `--deep`, `-f`.
- **`ado-releases-scan -o <org> -p <project> [date-pred]` (bash)** — enumerates every
  release definition, classifies all deployments, writes `release-failures.{md,csv,json}`
  to `--output-dir` (success rate, by-category, by-pipeline, by-environment,
  failed-deployment table). `--deep`, `--name-filter`, `--definition-ids`. Run this
  **alongside** `ado-builds-scan` for a complete picture — builds + releases.

### ADO work items

- **`ado-my-items` (bash)** — WIQL "my items" (assigned, not
  Closed/Removed/Resolved/Ready for Production). `-o org -p project -a assignee
  -f table|json`. `-o`/`-p` are **required** (no default — it never guesses the
  org/project); assignee defaults `@me`. Surfaces the real `az` error on failure
  (e.g. `TF400813` not-authorized) instead of a generic "are you logged in?".
- **`ado-create-tasks <tasks.json>` (python)** — creates child Tasks under user
  stories; inherits parent Area/Iteration; idempotent by title. `--dry-run`,
  `--yes`. JSON shape documented in the script header.
- **`ado-approve-deploy` (bash)** — approves/rejects a paused
  `ManualValidation@0` gate so a deploy stage proceeds (e.g. promote a dev
  deploy to test). **Everything explicit — `-o <org> -p <project> --build <id>`
  are required, no defaults, and it never selects a run for you.** Plus
  `--stage <substr>` (test/qa/prod), `--list`, `--reject`, `-m`, `--dry-run`;
  refuses to act if a stage matches >1 waiting gate (unless `--all`). The
  non-obvious bit it encapsulates: resume the task via the **Approvals-Update**
  API keyed by the timeline record's `identifier` (there is no
  `distributedtask/manualvalidations` route). Deploy approvals are deliberate —
  if the build/stage isn't clear from the human, ask. Details in
  `ado-cli-reference.md` → "Approving a ManualValidation gate".
- **`ado-retire-repo` (bash)** — retire a git repo: disable+hide it and archive
  the pipelines it orphans. **Dry-run plan by default**; `--apply` to execute.
  Finds build pipelines BOUND to the repo (by `repository.id`, never by name) and
  the classic releases that deploy it, then disables them and moves them into a
  graveyard folder (`\Retired\<repo>`; override with `--graveyard`). `--delete`
  removes them instead of archiving. **The repo is only ever disabled
  (`isDisabled=true`), never deleted — history is preserved.** `-o -p -r`
  required; `--no-releases`, `-y/--yes`. The gotcha it encapsulates: a build def
  bound to a disabled repo cannot be saved (`TF401019`), so it edits pipelines
  first and disables the repo last (re-enabling briefly if already disabled).
  Variable groups, service connections and environments are left untouched.
- **`reconcile-todos` (bash+python)** — closes stale opencode session todos by
  cross-checking ADO. For every session with open (pending/in_progress) todos it
  extracts the PR/WI ids named in the session title (only numbers anchored to a
  `PR`/`work item`/`bug`/`feature`/`spike` keyword or an ADO URL — bare numbers
  like personnr/buildId/timestamps are ignored), queries the live PR status /
  work-item state via `az rest`, and marks the session's todos `completed` iff it
  has ≥1 resolvable id and **all** resolvable ids are terminal (PR
  completed/abandoned; WI Closed/Removed/Resolved/Ready for Production). Sessions
  with an active PR/open WI, or with no resolvable id, are left untouched.
  Deterministic given ADO state. **Dry-run by default; `--apply` to write.**
  `-o org -p project` (default `imdidev`/`Bosettingsprosjekt`), `--db PATH`,
  `--json`. Verifies the Entra token against the org's `connectionData` first.
  This is the automation of the `standup` skill's session-DB reconcile pass.
- **PowerShell backlog toolkit (`~/.claude/ado/*.ps1`)** — all take
  `-Config <org>-<project>` matching a file in `~/.claude/ado/configs/`
  (nix-generated). `New-AdoWorkItem`, `Import-AdoBacklog` (seed, `-WhatIf`),
  `Export-AdoBacklog` (board → JSON + wiki md), `Set-AdoBacklogOrder`
  (StackRank). `Ado.Common.ps1` holds shared helpers (config load, login
  assert, title/id lookups).

## Gotchas

- **zsh doesn't word-split unquoted variables.** Looping over a space-separated
  string (`for d in $repos`) treats the whole string as one item. Use a real
  array (`repos=(a b c); for d in $repos`) or `${=repos}`.
- **`find-prs` is single-repo; `azprs` is org-wide.** For "all my PRs" reach for
  `azprs <org>`. To sweep many local clones with `find-prs`, iterate with
  `-C <dir>` over an array of repo dirs.
- **`pr-review` never posts; `pr-review-post` does.** Two steps on purpose:
  generate/inspect JSON, then publish.
- **Most scripts auto-run `az login`** when the ADO token is missing, but that
  needs a TTY. In headless contexts ensure a valid `az` session first.
- The `az`/ADO CLI flag rules and PR-thread API live in
  `~/.claude/ado-cli-reference.md` — read it before non-trivial `az boards`/PR
  thread work.
