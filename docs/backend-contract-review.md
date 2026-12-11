# Backend contract review packet

Status: candidate for Ryan, Benjamin and Nathan; implementation snapshot 2026-11-15.
Owner: Andrew (@aaronandrew146-stack). This updates the review process, not locked ADRs.
The existing proposal remains historical input; this packet and the executable
candidate describe current code. None of the pending decisions is approved by
appearing in this document or a PR.

## Contract artifacts and boundaries

- `contract/v1/openapi.json`: OpenAPI 3.1.1, document version
  `1.0.0-candidate.2`; wire `contract_version` remains 1.
- `contract/v1/sync-batch.schema.json`: JSON Schema 2020-12 shapes. Runtime
  validation additionally enforces calendar validity, paired GPS, UUID
  relationships and configured limits. SQL enforces references and scope.
- `contract/fixtures/contract-cases.json`: synthetic valid/invalid payloads.
  A shape-valid correction is NOT a supported storage operation.
- `supabase/functions/_shared/contract_examples_test.ts`: tests the published
  examples against a pinned test-only schema compiler and the actual validator.
- `supabase/functions/sync-batch/commit_reply.ts`: reject malformed RPC replies
  before returning acknowledgements. This does not prove storage durability;
  the existing transaction and response-after-commit sequence supply that guarantee.

No production URL, credentials, account setup or permissive endpoint is provided.
The documented local URL requires a running local stack. Hosted gateway/auth errors
may differ from handler JSON and must be verified in staging.

## Agreed invariants versus candidate choices

| Topic | Established / implemented | Still needs team decision |
|---|---|---|
| IDs/history | Client UUIDv4, immutable original ledger; append-only triggers; retries keep IDs (ADR 0001) | Correction actors, approval/closure and replacement-device handling |
| Batch | Andrew approved all-or-nothing persistence | Integration recovery UX and operational limits |
| Fields | Andrew approved current mobile fields as a candidate: captain_id, unit, whole-kg estimates, departed/returned crew, Other species | Joint final field dictionary and completeness of fishing effort; mapping captain_id -> fisher_id |
| Effort | Candidate trip departure, arrival, crew and optional distance | Required measurements/units and any additional product fields; do not invent gear/duration fields |
| GPS | Candidate paired nullable lat/lon, nonnegative accuracy | No-fix UX, required accuracy, location readers/retention |
| Time | Keep raw timestamps/skew; server receipt time separate | Unknown skew measurement source and temporal policy; do not rewrite client time |
| Species | Preserve local name and unmatched text | Reference source, reconciliation actor and approved mapping rules |
| Unit | Candidate captain estimates are whole kg; plant decimal weights are separate | Any additional units and approved conversion applicability/versioning |
| Zero catch | Candidate permits close total 0 and empty catch_ids; server sums actual catches | Product acceptance of the complete zero-catch journey |
| Trip membership | Draft uses catch.trip_id; catch_ids is a checked snapshot, not authority | Late arrivals, close semantics and eventual snapshot removal/retention |
| Plant | Minimal receive/weight/receipt/read scope in ADR 0003 | Weighing granularity, partial/combined deliveries, discrepancy treatment, receipt fields and recipient |

## Authorization matrix (candidate, not enrolment approval)

| Actor/action | Current behavior | Proposal / gate |
|---|---|---|
| Missing/invalid bearer | Handler rejects; token verified through Auth /user | Keep verified identity; credential delivery/renewal policy pending Ryan |
| Authenticated but unregistered/revoked device | RPC denies; newest server-ordered device event controls status | Enrolment/revocation operations still need approved trusted admin workflow |
| Enabled device, own fisher/vessel/trip | Draft accepts supported kinds after validation, references and scope checks | One immutable assignment is a candidate; Ryan decides permitted cardinality/recovery |
| Device submits another device/fisher/vessel | Denied even if client JSON claims permission | Never authorize from user-editable metadata or submitted IDs |
| Device corrects a catch | Shape recognised, persistence returns 422 | Ryan decides actor, approval, chain and settlement closure; then implement |
| Device reads data | No read endpoint or client table access | Build scoped bootstrap/feed/effective reads after read policy approval |
| Plant staff weighs/receipts/reads | No implemented workflow | Ryan/Nathan approve actor and scope; Andrew implements; single write path retained |
| Administrator enrols/reassigns/recovers | No adapter; tests seed synthetic rows only | Proposed trusted admin verifies device ownership and records immutable events; not approved |
| Service role | Server-only RPC execution, no direct ledger DML grants in draft | Never distribute to apps; verify deployed grants when account access exists |
| Reviewer marks being_checked/cleared | Mobile supports status consumption; backend absent | Ryan identifies actors, meaning and allowed state transitions |

## Request, persistence and error semantics

`POST /sync-batch` uses `application/json` and a verified bearer credential.
The current wrapper is disabled unless explicitly configured; it rejects browser
Origin requests. Supported persistence kinds are trip_start, catch, trip_close.
Order dependent records before their dependants. Corrections remain unavailable.

Success is HTTP 200 with version 1 and a result for every submitted record:
`inserted` or `already_present`. Repeated IDs are legal; response multiplicity
must match submissions. UUID case is canonicalised by PostgreSQL. The new reply
guard rejects missing/foreign/extra acknowledgements, unknown statuses, mixed
error/success or malformed reply structures with safe retryable 503. It never
manufactures a success response from a malformed RPC result.

A retry of identical canonical content is harmless. Changed content under an
existing ID returns 409; never overwrite it. An atomic rejection commits none
of the new records and identifies the failing record where known. A transport
failure after commit has an unknown outcome: resend unchanged IDs.

| HTTP | Current meaning | Client action |
|---|---|---|
| 400 | Malformed envelope/JSON/header/media type | Pause; fix input/configuration, retain queue |
| 401 | Credential missing/invalid | Renew/recover credential before automatic sending resumes |
| 403 | Origin denied or unregistered/revoked/out-of-scope device | Pause and recover access; never auto-retry indefinitely |
| 405 | Wrong method | Fix request construction |
| 409 | ID conflict or closed trip | Hold identified record and dependencies; resolve without mutation |
| 413 | Byte/record limit, checked before any commit | Split while preserving dependency order and IDs; single oversized row needs intervention |
| 422 | Invalid record/reference or disabled kind | Hold failing record/dependencies; retry independent rows; never drop corrections |
| 429 + retryable=true | `rate_limited`; only if the optional limiter is configured (off by default, PENDING T04) | Wait Retry-After seconds, resend unchanged IDs; nothing was written |
| 503 + retryable=true | `request_deadline_exceeded`: whole-request deadline passed or client left before commit (nothing written); `sync_unavailable`: upstream failure, malformed RPC reply or deadline during commit (unknown outcome) | Back off and resend unchanged IDs |
| 503 + retryable=false | Disabled/invalid server configuration | Wait for explicit configuration recovery |

The request deadline (`LIBEP_SYNC_REQUEST_DEADLINE_MS`) bounds the credential check,
body read, validation and commit; a commit is never started after it passes. A deadline
that fires during the commit cannot prove nothing was written, so it is reported as
`sync_unavailable`. The 429 mechanism is implemented but disabled by default; it is
per device and per function instance, and no limits are approved (PENDING T04).
Benjamin: the mobile queue must treat 429 like a retryable 503 and honour Retry-After.
Do not claim deployed auth, automatic credential recovery or browser support.

## Decision requests for independent review

Ryan: T02-T04 in `backend-task-register.md` cover device policy; correction/late
catch/plant policy; reference sources and operating targets. Record each outcome
with date, approver and accepted examples. Until then affected behavior stays
unavailable or explicitly candidate. No production decisions are inferred from silence.

Benjamin: confirm payload examples, acknowledgement/error behavior, atomic
failure dependency handling and credential recovery. Fix T17-T19 before real
transport enablement. Confirm held corrections do not silently disappear.

Nathan: confirm receiving granularity, receipt requirements, actor/read scopes
and browser integration approach with Ryan before API/schema binding.

Andrew: maintain this proposal, translate accepted decisions into forward-only
migrations and tests, and request independent review. Do not self-approve #44.

## Reproduction

From repository root, with pinned Deno 2.9.6:

```sh
bash scripts/ci/check-backend.sh
node scripts/check-logbook-contract.mjs /path/to/mobile/src/data/sync/payload.ts
```

The first command caches pinned test dependencies on initial use; test execution
has no network/filesystem permissions. Commit `supabase/functions/deno.lock`.
Fixtures are for local tests only, not hosted imports. Database tests use synthetic
Auth/device/reference rows inside test transactions; no approved administrator
provisioning flow exists yet. Never copy test setup into a hosted project.
