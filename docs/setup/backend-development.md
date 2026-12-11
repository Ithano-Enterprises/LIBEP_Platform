# Backend development and verification

This setup is local. Do not link a hosted project to run these checks. The backend
foundation provides
UUIDv4 validation, append-only guards, bounded request parsing and exact conversion
arithmetic. It is not a deployed sync endpoint or an accepted schema contract.
See the [shared handoff](../backend-handoff.md) before integrating an app.

## Prerequisites

- Git and Bash (Git Bash on Windows).
- Deno 2.9.6, matching CI.
- Supabase CLI 2.116.0, matching CI.
- A working Docker installation and daemon for database checks.

Run the prerequisite check from the repository root:

```sh
bash scripts/check-backend-tools.sh
```

It reports missing commands, versions that differ from the CI pins (read from
`.github/workflows/db-migrations.yml`) and an unavailable Docker daemon. It exits
nonzero when any prerequisite is missing or mismatched, and does not print keys
or start/reset anything.
Tools can be on PATH or provided as executable paths using `DENO_BIN`,
`SUPABASE_BIN` and `DOCKER_BIN`. The checker does not start/reset databases, but
an invoked CLI may initialize its own local configuration when reporting its
version. Node/npm are not required by the committed backend test harness.

For a downloaded Deno executable outside PATH:

```sh
DENO_BIN="/absolute/path/to/deno" bash scripts/ci/check-backend.sh
```

For the prerequisite check, supply the locations that differ on your machine:

```sh
DENO_BIN="/absolute/path/to/deno" SUPABASE_BIN="/absolute/path/to/supabase" bash scripts/check-backend-tools.sh
```

These variables contain an executable path, not a command with arguments. They
do not install tools or replace Docker. Use the selected Supabase executable
when running database commands below, or add its directory to PATH.

## Fast checks (no Docker or credentials)

```sh
bash scripts/ci/check-backend.sh
```

This formats/checks source, lints, typechecks all TypeScript files (including
helpers and tests), and runs Deno unit tests. Tests receive no environment,
network, file or subprocess permissions by default. Add narrow permissions
only to a separately identified integration test command when needed.

The suite covers the UUIDv4 syntax constraint, bounded request input, the
candidate logbook validator, published contract examples and the disabled
sync-batch handler with injected dependencies. See the verification record below
for the current count. Unit tests do not establish database uniqueness, record
ownership or deployed sync behavior.

## Database checks (Docker required)

Run from the repository root, using only the local stack:

```sh
supabase db start
supabase db reset --local
supabase test db --local
```

The reset erases the local development database and replays migrations. Preserve
any local data you need first. Never add --linked or a hosted database URL.

Then run the parallel-session sync tests (T12; needs `jq`, local stack only):

```sh
bash scripts/ci/check-sync-concurrency.sh
```

Add transactional pgTAP cases in supabase/tests as migrations are introduced.
There are 16 ledger-invariant, 17 conversion and 54 atomic-sync assertions,
87 in total. Full application schema acceptance cases remain incomplete. If no SQL cases are
present, CI reports that explicitly. The broader local
stack needed for future endpoint integration can be started with supabase start;
that step is not needed for the credential-free unit tests.

## Verified local replay (T24)

2026-12-11, PR #44 branch `feat/backend-sync-contract` at `2a7160f` plus the
corrected `scripts/check-backend-tools.sh`. Run on a 2-core GitHub Codespace
(Ubuntu 24.04.5 LTS, x86_64), not a hosted Supabase project: nothing was linked.

| Tool | Version |
|---|---|
| Docker (client and server) | 29.9.2-2 |
| Supabase CLI | 2.116.0 (CI pin) |
| Local Postgres image | public.ecr.aws/supabase/postgres:17.6.1.165 |
| Deno | 2.9.6 (CI pin) |

Results: `check-backend-tools.sh` passed; `supabase db start` then
`supabase db reset --local` applied all 5 migrations from clean;
`supabase test db --local` passed 87/87 pgTAP assertions in 3 files;
`check-backend.sh` passed fmt, lint, typecheck and 101/101 Deno tests;
`check-migrations.sh` with `BASE_REF=Develop` passed.

Andrew's macOS workstation still has no Docker or Supabase CLI and Deno 2.9.1,
so the tool check correctly fails there. A Codespace is the supported fallback:
install the pinned CLI and Deno under `~/.local/bin` from their GitHub release
archives, then run the commands above. Later task records in the task register
list newer replay counts.

## CI and remaining setup

The Database workflow runs on every PR so its job names are stable candidates
for required checks. It pins both runtimes, replays the database and runs any SQL
acceptance tests, then independently runs Deno checks and unit tests. Branch
rulesets are not changed by this PR. Requiring the new check names is a separate
administrative step after these jobs pass and this workflow is adopted.

No root npm workspace or package.json is introduced. App projects keep their
own tooling. These checks can run while Phase 1 remains under review, because
they do not invent catch fields, effort measurements or receipt requirements.
