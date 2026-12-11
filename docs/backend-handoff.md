# Shared backend handoff

Updated 2026-12-11. Andrew owns the backend; Benjamin owns the phone app; Nathan
owns the dashboard; Ryan approves product decisions and coordinates merges.

## What to depend on

Develop at `3d86cd8` contains merged backend helpers (#20/#26) and Expo scaffold
(#29). #18 published a proposal, not an approved complete schema. #22/#24 were
closed after consolidation; do not replay the old stacked merge sequence.

Open PR #44 (ready for review, not a draft) adds private application tables,
candidate device scope and authenticated atomic trip-start/catch/close intake, an
acknowledgement guard, a request deadline, an optional rate limiter (off) and
parallel-session tests. It remains disabled and unmerged. Inspect it
on its feature branch; do not duplicate its migrations on an app branch.

- [API candidate and fixtures](../contract/README.md): wire contract version 1.
- [Authorization and decisions](backend-contract-review.md): explicit pending rules.
- [Task register](backend-task-register.md): owners, evidence, dependencies, tests.
- [Deployment readiness](backend-deployment-readiness.md): existing account access,
  name-only secrets inventory and gated staging/recovery plan.

## Backend integration boundary

Apps use the HTTP contract, never Deno server modules, service-role keys or direct
ledger writes. All mutations go through sync-batch. Private helper functions are
not client APIs. Effective reads/feed/bootstrap and plant writes remain incomplete.
A matching payload fixture does not mean correction storage is available.

The candidate validator recognises four kinds; persistence accepts only trip_start,
catch and trip_close. Corrections return 422 and roll back the batch. Never remove
or rewrite an offline correction merely to get a successful upload. Browser Origin
requests are denied until a reviewed dashboard integration approach exists.

## Work in parallel

Benjamin can fix T17-T19 now (expected regression tests:
[mobile defect checklist](review-checklists/mobile-defects.md)), then integrate
T20-T21. The phone queue must treat 429 `rate_limited` like a retryable 503 and
honour Retry-After. Nathan has a plant dashboard scaffold on
`feat/plant-dashboard-scaffold` and can build mocked receiving screens while
T03/T14/T15 are resolved.
Andrew completes contract and acknowledgement tests now, then policy-dependent
schema/read/auth work when decisions are accepted. Ryan resolves T02-T04 and
independently reviews the current PR heads. Owner assignments are recorded in the
task register; they do not imply that teammates have already accepted decisions.

## Verify

```sh
bash scripts/check-backend-tools.sh
bash scripts/ci/check-backend.sh
node scripts/check-logbook-contract.mjs /path/to/mobile/src/data/sync/payload.ts
```

Deno tests need no cloud credentials. Initial dependency caching needs registry
access; tests run without ambient permissions. Database replay and
`scripts/ci/check-sync-concurrency.sh` need Docker and the pinned Supabase CLI; a
GitHub Codespace works when a laptop cannot run Docker. Use only local resets. Synthetic fixture identities must
never be imported into the separate hosted team project.

For integration, first verify project identity and access with Benjamin/Ryan.
Do not create a new project or use the unrelated connected Fuelora account.
