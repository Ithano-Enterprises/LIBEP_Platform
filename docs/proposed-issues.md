# Proposed GitHub issues for Andrew's remaining backend tasks

DRAFT for Ryan's review, 2026-12-11. None of these issues exist on GitHub yet; nothing
was created, assigned or milestoned. Generated from
[backend-task-register.json](backend-task-register.json), which stays the source of
truth. Milestones are proposals: M1 (Fisher logbook) or M4a (Plant receiving, minimal).
T24 is complete and needs no issue. Policy values stay PENDING T02-T04.

Suggested labels: `backend`, plus `blocked: decision` where a dependency is T01-T04.

| Issue | Task | Milestone | Priority | Status | Blocked by |
|---|---|---|---|---|---|
| docs(contract): accept the shared backend contract (T01) | T01 | M1 | P1 | Blocked by product decisions | T02-T04 |
| docs(contract): publish machine-readable contract and examples (T05) | T05 | M1 | P1 | Partially implemented | T01 for acceptance |
| feat(schema): complete identity lifecycle (T06) | T06 | M1 | P1 | Blocked by product decisions | T02 |
| feat(schema): import references and expose scoped bootstrap (T07) | T07 | M1 | P1 | Blocked by product decisions | T02,T04 |
| feat(schema): persist immutable corrections (T08) | T08 | M1 | P1 | Blocked by product decisions | T03 |
| feat(schema): provide authorised effective read model (T09) | T09 | M1 | P1 | Not implemented | T02,T08 |
| feat(schema): complete reconciliation and conversion reporting (T10) | T10 | M1 [TO CONFIRM: reporting may belong to M4a] | P2 | Blocked by product decisions | T02,T04,T09 |
| feat(sync): deliver incremental device feed (T11) | T11 | M1 | P1 | Not implemented | T02,T09; T15 for plant events |
| test(sync): verify atomic persistence under concurrency (T12) | T12 | M1 | P1 | Partially implemented | T03,T24 |
| feat(sync): finish request resource controls (T13) | T13 | M1 | P1 | Partially implemented | T04 |
| feat(sync): enable an approved browser integration path (T14) | T14 | M4a | P1 | Blocked by product decisions | T02,T03; Nathan architecture |
| feat(sync): build minimal plant receiving backend (T15) | T15 | M4a | P1 | Blocked by product decisions | T03,T06,T09,T14 |
| test(sync): guard durable acknowledgement replies (T16) | T16 | M1 | P1 | Awaiting independent review | Independent of product decisions |
| docs: repair task/status documentation (T26) | T26 | M1 | P2 | Partially implemented | Ryan review for team schedule |
| chore(ops): audit actual hosted schema and security (T28) | T28 | M1 | P1 | Requires cloud access to verify | T27 |
| chore(ops): prepare reviewed deployment and forward recovery (T29) | T29 | M1 | P1 | Partially implemented | T27,T28; architecture review |
| chore(ops): implement sync observability (T30) | T30 | M1 [TO CONFIRM: operational, may span M4a] | P2 | Not implemented | T04,T27; monitoring architecture |
| test(e2e): prove end-to-end integration (T32) | T32 | M1, then M4a for the plant leg | P1 | Awaiting verification | T06-T15,T17-T22,T27 |

## Issue bodies

### T01: docs(contract): accept the shared backend contract (T01)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Ryan, Benjamin, Nathan
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 1
- **Current status:** Blocked by product decisions
- **Dependencies:** T02-T04
- **Evidence so far:** docs/libep-backend-contract-proposal.md; #34 change request remains active.
- **Work:** Reconcile catch/effort, GPS/no-fix, raw timestamps, whole-kg candidate, zero catches and fisher/device/trip/receiving relationships. Record accepted versus proposed rules.
- **Files:** contract/v1/; docs/backend-contract-review.md
- **Test and done criteria:** Ryan, Benjamin and Nathan record decisions; fixture/validator examples agree with the accepted version.

### T05: docs(contract): publish machine-readable contract and examples (T05)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin, Nathan
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 1
- **Current status:** Partially implemented
- **Dependencies:** T01 for acceptance
- **Evidence so far:** Commit a855ab3. 2026-12-11: OpenAPI bumped to 1.0.0-candidate.2 (still candidate) with a 429 + Retry-After, 413/503 response examples (body_too_large, rate_limited, request_deadline_exceeded, sync_unavailable, sync_not_enabled) and runtime configuration names. contract_examples_test.ts now checks every published response example against the JSON Schema and checks that the real handler returns exactly those bodies and headers. Request shapes and fixtures are unchanged (tasks 2-4 changed no request shape). Mobile #43 946b10d buildBatch check PASS. Deno 122/122. Acceptance still needs T01.
- **Work:** Maintain versioned OpenAPI/JSON Schema, valid/invalid fixtures, support matrix and error/retry instructions. Candidate remains distinct from approved policy.
- **Files:** contract/; supabase/functions/_shared/contract_examples_test.ts
- **Test and done criteria:** Schema examples and actual validator agree in CI; consumers can see which kinds persist and which are disabled.

### T06: feat(schema): complete identity lifecycle (T06)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: none; independent reviewer required
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 2
- **Current status:** Blocked by product decisions
- **Dependencies:** T02
- **Evidence so far:** 20261029103753_device_scope.sql contains private candidate tables, no enrolment adapter.
- **Work:** Implement approved administrator/device provisioning, renewal/revocation and recovery through controlled single-write-path operations. Preserve old assignments.
- **Files:** supabase/migrations/ (new only); supabase/functions/
- **Test and done criteria:** Tests reject cross-fisher/device operations, revoked credentials and unauthorized administration; approved recovery preserves history.

### T07: feat(schema): import references and expose scoped bootstrap (T07)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 2
- **Current status:** Blocked by product decisions
- **Dependencies:** T02,T04
- **Evidence so far:** Minimal fishers/vessels/landing_sites/species tables; seed.sql contains no real data.
- **Work:** Validate authoritative imports and versioned bootstrap; keep synthetic fixture identities out of hosted services.
- **Files:** supabase/migrations/ (new only); supabase/functions/
- **Test and done criteria:** Import validation, unknown references, bootstrap scoping and repeat import behavior pass tests.

### T08: feat(schema): persist immutable corrections (T08)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: none; independent reviewer required
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 4
- **Current status:** Blocked by product decisions
- **Dependencies:** T03
- **Evidence so far:** Validator accepts correction shape; RPC returns record_kind_not_enabled.
- **Work:** Add approved correction ledger, chain/predecessor checks, permissions, closure rules and durable replay behavior.
- **Files:** supabase/migrations/ (new only); supabase/tests/; supabase/functions/
- **Test and done criteria:** Concurrent/stale corrections, forbidden actors, retries and atomic rollback tested; original catches never change.

### T09: feat(schema): provide authorised effective read model (T09)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Nathan, Benjamin
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 2
- **Current status:** Not implemented
- **Dependencies:** T02,T08
- **Evidence so far:** No v_catches_effective or application read endpoints in #44.
- **Work:** Implement effective reads using approved correction precedence and role/device scopes; enforce grants/RLS and view security.
- **Files:** supabase/migrations/ (new only); supabase/tests/
- **Test and done criteria:** Unauthorised callers cannot read rows; allowed callers see original/effective values and history consistently.

### T10: feat(schema): complete reconciliation and conversion reporting (T10)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: none; independent reviewer required
- **Milestone:** M1 [TO CONFIRM: reporting may belong to M4a] | **Priority:** P2 | **Phase:** 4
- **Current status:** Blocked by product decisions
- **Dependencies:** T02,T04,T09
- **Evidence so far:** species_freetext exists in draft; kg_from_factor is arithmetic only.
- **Work:** Add reconciliation workflow, versioned source-backed factors, v_catch_kg and v_reconciliation_queue; preserve unknown and partial totals.
- **Files:** supabase/migrations/ (new only); supabase/tests/
- **Test and done criteria:** Tests cover unmatched names, factor provenance/applicability, missing factors and accurate partial reporting.

### T11: feat(sync): deliver incremental device feed (T11)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin, Nathan
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 3
- **Current status:** Not implemented
- **Dependencies:** T02,T09; T15 for plant events
- **Evidence so far:** Mobile queue.applyFeed exists; backend feed does not.
- **Work:** Provide authorised stable-cursor updates for acknowledgements, effective records, approved review events and plant weights.
- **Files:** supabase/functions/; supabase/migrations/ (new only); contract/
- **Test and done criteria:** Pagination/replay cannot lose or expose records; scope changes and duplicate feed consumption are tested.

### T12: test(sync): verify atomic persistence under concurrency (T12)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 3
- **Current status:** Partially implemented
- **Dependencies:** T03,T24
- **Evidence so far:** Commit 5fa355b. 2026-12-11: scripts/ci/check-sync-concurrency.sh runs real parallel psql sessions on the local stack: (a) 4 concurrent identical batches and a cross-device same-ID race persist once; (b) conflicting contents give one 200 and one 409 id_conflict, no overwrite; (c) revocation-first, batch-first and 5 simultaneous races are all-or-nothing; (d) a resend after a lost ack, or racing the uncommitted original, returns already_present with stored rows unchanged. 29/29 checks, 3 consecutive runs, cleans up its own rows; wired into the Database workflow. Late catch after close is PENDING T03, so the task stays partial.
- **Work:** Add parallel-session collision/revocation and lost-ack tests; implement late-catch changes only after approval.
- **Files:** supabase/tests/; scripts/; new migration only if required
- **Test and done criteria:** Same-ID concurrent requests persist once; changed contents fail; revocation ordering and full rollback are demonstrated.

### T13: feat(sync): finish request resource controls (T13)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: none; independent reviewer required
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 3
- **Current status:** Partially implemented
- **Dependencies:** T04
- **Evidence so far:** Commit 4889102. 2026-12-11: mechanism only. LIBEP_SYNC_REQUEST_DEADLINE_MS (required) bounds the credential check, body read, validation and commit and also fires on client disconnect; stalled bodies and upstreams are cancelled; no commit starts after the deadline (503 request_deadline_exceeded, nothing written); a deadline during commit is 503 sync_unavailable (unknown outcome). Optional per-device fixed-window limiter, off by default (LIBEP_SYNC_RATE_LIMIT), returns 429 rate_limited with Retry-After. 12 tests in sync-batch/resource_controls_test.ts cover a stalled body, stalled upstreams, oversize requests with no commit, and 429 when enabled; 2 mutation checks caught. Documented in OpenAPI and contract/README. Deno 120/120, pgTAP 87/87, T12 29/29. Deadline and limit values plus a shared limiter are PENDING T04.
- **Work:** Add configurable request deadline/cancellation and agreed rate-limit enforcement, with documented recoverable responses.
- **Files:** supabase/functions/; contract/; tests
- **Test and done criteria:** Stalled bodies/upstreams terminate; oversize requests cannot commit; rate limits and retry instructions are tested.

### T14: feat(sync): enable an approved browser integration path (T14)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Nathan
- **Milestone:** M4a | **Priority:** P1 | **Phase:** 3
- **Current status:** Blocked by product decisions
- **Dependencies:** T02,T03; Nathan architecture
- **Evidence so far:** handler.ts rejects every Origin header.
- **Work:** Agree allowed origins/CORS or a trusted dashboard server adapter; retain sync-batch as the only mutation path.
- **Files:** supabase/functions/sync-batch/; contract/
- **Test and done criteria:** Allowed dashboard calls succeed, unapproved origins fail and preflight/auth cases are tested.

### T15: feat(sync): build minimal plant receiving backend (T15)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Nathan, Benjamin
- **Milestone:** M4a | **Priority:** P1 | **Phase:** 4
- **Current status:** Blocked by product decisions
- **Dependencies:** T03,T06,T09,T14
- **Evidence so far:** No plant ledger, weighing persistence or receiving receipt implementation.
- **Work:** Add approved receiving linkage, exact decimal weights/discrepancies, staff permissions, receipt records and feed integration.
- **Files:** supabase/migrations/ (new only); supabase/functions/; contract/
- **Test and done criteria:** Retries do not duplicate weights/receipts; approved permissions and phone-to-plant round trip pass.

### T16: test(sync): guard durable acknowledgement replies (T16)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: none; independent reviewer required
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 3
- **Current status:** Awaiting independent review
- **Dependencies:** Independent of product decisions
- **Evidence so far:** Commit 2a757e8. 2026-12-11: guard reviewed against the SQL reply shapes; no defect found. Added sync-batch/commit_reply_test.ts (4 focused tests) and 3 handler/adapter tests: repeated-ID multiplicity, foreign IDs, unknown RPC statuses, malformed entries/envelopes, all 503 retryable with no acknowledgements; reordered results and canonical UUID case still accepted. Each of 4 guard mutations fails 2+ tests. Full suite 108/108 Deno, 87/87 pgTAP. Needs an independent reviewer.
- **Work:** Reject incomplete, foreign, duplicate-count or malformed acknowledgements; preserve legitimate repeated IDs and canonical UUID casing.
- **Files:** supabase/functions/sync-batch/commit_reply.ts; handler.ts; handler_test.ts
- **Test and done criteria:** Focused tests and CI pass; malformed replies return safe retryable 503 with no acknowledgements; independent review complete.

### T26: docs: repair task/status documentation (T26)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Ryan
- **Milestone:** M1 | **Priority:** P2 | **Phase:** 5
- **Current status:** Partially implemented
- **Dependencies:** Ryan review for team schedule
- **Evidence so far:** 2026-12-11: README, phase-status, backend-handoff, backend-progress-explained and this register updated to the verified PR/branch state. Issue list drafted in docs/proposed-issues.md (not created on GitHub). Ryan still needs to review it, and owners/milestones need setting on GitHub.
- **Work:** Maintain current inventory and file evidence; reopen/create remaining tasks after review, assign owners and milestones; correct contradictory status text.
- **Files:** docs/backend-task-register.json; docs/backend-task-register.md; README.md; status docs
- **Test and done criteria:** Every remaining task has owner/dependency/test/done criteria; completed helper work is not labelled a complete product.

### T28: chore(ops): audit actual hosted schema and security (T28)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 6
- **Current status:** Requires cloud access to verify
- **Dependencies:** T27
- **Evidence so far:** No LIBEP hosted tables/functions/advisories inspected.
- **Work:** Compare migration history and SQL objects; inspect RLS/grants, privileged functions, Auth/gateway, deployed versions, logs and advisers.
- **Files:** docs/backend-deployment-readiness.md; future audit evidence
- **Test and done criteria:** Applied/pending/drift matrix and security findings are evidenced; findings become owner-assigned tasks.

### T29: chore(ops): prepare reviewed deployment and forward recovery (T29)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin
- **Milestone:** M1 | **Priority:** P1 | **Phase:** 6
- **Current status:** Partially implemented
- **Dependencies:** T27,T28; architecture review
- **Evidence so far:** config.toml exists; this increment adds readiness/runbook documentation; no deployment workflow.
- **Work:** Inventory secret names; pin CLI; document schema/API compatibility, disabled-first staging, explicit release approval and forward-fix recovery.
- **Files:** docs/backend-deployment-readiness.md; supabase/config.toml; future approved workflow
- **Test and done criteria:** Andrew/Benjamin review target/versions/gates; staging rehearsal later proves function+migration procedure. No automatic live changes.

### T30: chore(ops): implement sync observability (T30)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin
- **Milestone:** M1 [TO CONFIRM: operational, may span M4a] | **Priority:** P2 | **Phase:** 6
- **Current status:** Not implemented
- **Dependencies:** T04,T27; monitoring architecture
- **Evidence so far:** Safe errors exist; metrics, alert ownership and log retention absent.
- **Work:** Specify/implement redacted failure/latency/denial monitoring and agreed alerts; exclude tokens and raw catch/location payloads.
- **Files:** supabase/functions/; docs/backend-deployment-readiness.md
- **Test and done criteria:** Test outage/auth failure produces actionable redacted diagnostics and an agreed alert path.

### T32: test(e2e): prove end-to-end integration (T32)

- **Owner:** Andrew (@aaronandrew146-stack). Collaborators: Benjamin, Nathan
- **Milestone:** M1, then M4a for the plant leg | **Priority:** P1 | **Phase:** 7
- **Current status:** Awaiting verification
- **Dependencies:** T06-T15,T17-T22,T27
- **Evidence so far:** No real-device/hosted/plant acceptance run; passing unit tests do not cover it.
- **Work:** Coordinate synthetic staging accounts and offline catch -> secure sync -> persist once -> scoped read -> approved correction -> receiving/receipt journey.
- **Files:** docs/backend-deployment-readiness.md; integration tests
- **Test and done criteria:** Recorded device/server evidence covers lost response, outage, duplicates, permissions, corrections and plant decimals.
