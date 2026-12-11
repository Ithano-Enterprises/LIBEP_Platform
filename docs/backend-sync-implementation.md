# M1 backend implementation status

Updated 2026-12-11. Authoritative planning: [task register](backend-task-register.md),
[contract review](backend-contract-review.md), [phase status](phase-status.md).

## Verified baseline

Develop `3d86cd8`: #18/#20/#26/#29/#30 merged. #22/#24 closed, consolidated in #26.
Main `8f813a0` has foundations only. Backend #44 is open for review, not a draft; mobile
#31-43 remain unmerged. #34 remains a contract proposal with Ryan's changes requested.
The old #20 -> #22 -> #24 -> #26 merge sequence no longer applies.

## Implemented in open PR #44

Candidate four-kind validator; shared mobile fixture; minimal reference IDs and
candidate immutable device assignments/events; trip starts, catches, closes,
idempotency records and free-text side rows; atomic service-only RPC; verified
Auth user and scope/revocation checks; disabled HTTP handler. See
[atomic sync](setup/atomic-sync.md) for storage and security details.

## This implementation increment

- Versioned candidate OpenAPI and JSON Schema with valid/invalid payload fixtures.
- Tests compare published examples with the actual validator and schema compiler.
- RPC reply guard rejects incomplete/foreign/malformed acknowledgements while
  accepting valid reordered results, canonical UUID case and repeated input IDs.
- Current task inventory, authorization/decision matrix and infrastructure readiness
  plan. No business permissions, migration or application code changed.
- Test-only Ajv dependency pinned in Deno imports and lockfile; production handler
  has no schema-compiler dependency.

## Explicit limits

Enrolment remains pending Ryan. Corrections are shape-valid but cannot be stored.
Read views/feed/bootstrap, plant ledger/receipts, full request deadline/rate limits,
parallel concurrency evidence and real-device verification remain incomplete.
Browser Origin is rejected. The separate team project is user-confirmed but its
identity/deployed state requires access. No new project or deployment is authorised.

## Verification

```sh
bash scripts/ci/check-backend.sh
node scripts/check-logbook-contract.mjs /path/to/mobile/src/data/sync/payload.ts
```

Deno is pinned to 2.9.6; CLI to 2.116.0. Prior unchanged #44 CI run 40938717489
passed 83 Deno tests and 87 SQL assertions. This increment passes 101 local Deno tests, formatting, lint and type checks,
and the actual mobile buildBatch compatibility check (2026-11-15). Remote checks
for the new commit are recorded in the PR.
Fresh local replay (5 migrations, 87 pgTAP) passed 2026-12-11 in a GitHub Codespace; see setup/backend-development.md.

## 2026-12-11 increment

T24 local replay restored (Codespace); T16 acknowledgement tests; T12 parallel-session
tests; T13 request deadline and optional limiter; T05 contract candidate.2. Results on
the pinned tools: Deno 122/122, pgTAP 87/87, concurrency 29/29. Commits and statuses are
in the task register. Late catches, enrolment, limit values and corrections remain
pending Ryan (T02-T04).
