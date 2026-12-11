# Logbook contract candidate

Versioned candidate: `v1/openapi.json` and `v1/sync-batch.schema.json`.
Wire contract_version is 1; document version is 1.0.0-candidate.2 (adds 429,
the request deadline and runtime configuration names; still a candidate, not approved).
Andrew authorised the current mobile field names as a candidate and all-or-nothing
batches. Joint policy acceptance and device enrolment remain pending.

## Use and verify

- `fixtures/mobile-v0.2-batch.json`: original four-kind compatibility example.
- `fixtures/contract-cases.json`: complete valid/invalid examples; all synthetic.
- `v1/openapi.json`: local endpoint, request/response shapes, error/retry guidance
  and explicit supported/disabled persistence kinds.
- `../docs/backend-contract-review.md`: invariants, authorization matrix and decisions.

```sh
bash scripts/ci/check-backend.sh
node scripts/check-logbook-contract.mjs /path/to/mobile/src/data/sync/payload.ts
```

The Deno suite compiles JSON Schema and runs examples through the actual validator.
The Node check uses the actual mobile buildBatch. Neither proves device credentials,
SQL persistence, hosted deployment or real-phone behavior. Never send fixtures to
hosted services or copy synthetic SQL account setup into production.

## Shape versus behavior

Schema describes the current candidate shapes without choosing runtime limits.
Request controls (T13): a configurable whole-request deadline cancels stalled bodies
and upstreams; a timed-out or oversize request never starts a commit. Retry guidance:
503 `request_deadline_exceeded` and 429 `rate_limited` (Retry-After) mean nothing was
written; 503 `sync_unavailable` is an unknown outcome. Resend unchanged IDs in every
case. The rate limiter is off by default with no approved numbers (PENDING T04).
Runtime adds calendar and paired-GPS validation, UUID relationships and configured
limits. SQL enforces references, immutable device scope and atomic persistence.
Schema validation is never authorization. Original text/timestamps are preserved.

The four-kind mobile fixture includes a correction, but current storage only accepts
trip_start, catch and trip_close. Corrections produce 422 record_kind_not_enabled;
an atomic batch containing one is rejected. OpenAPI marks this boundary explicitly.
Plant fractional weights are not whole-kg captain estimates. No plant/read endpoint
is advertised before its contract and permissions exist.

Candidate source: mobile #43 at 946b10d and proposal #34 at 3701e4b. The older PDF
proposal is not an accepted replacement for those current field shapes. Locked ADRs
remain authoritative. Reference IDs and all example data are TEST ONLY.
