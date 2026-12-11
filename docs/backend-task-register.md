# Backend completion task register



Snapshot: 2026-12-11 (previous 2026-11-15); mobile test evidence from 2026-11-12. Owner assignments below are the working allocation requested by Andrew, based on docs/TEAM.md; they are not new GitHub issue assignments or teammate acceptance. Andrew is @aaronandrew146-stack, Benjamin @BenjaminKaggwa, Nathan @natemmuchai, Ryan @RWKarimi.



P1 = needed for first trustworthy integration/release; P2 = needed before operational/field acceptance. Missing implementation and decisions are not reproduced software defects. The three reproduced mobile defects are T17-T19.



## Complete and verified baseline



- #18 merged: contract proposal published, not product approval.

- #20 and #26 merged: Deno/CI tooling; UUID domain, immutable trigger, input guards and conversion helper. Paths: supabase/migrations/20261006*.sql, supabase/functions/_shared/{uuid,request_input}.ts, scripts/ci/check-backend.sh.

- Develop 3d86cd8 contains Expo scaffold (#29); main 8f813a0 still contains foundations only.

- #22/#24 are closed; their implementation was consolidated in #26. Do not re-merge or recreate those migrations.

- #44 at baseline 9a62e36 contains candidate private application tables and three-kind atomic intake, not deployed acceptance. Prior CI 40938717489 passed 87 SQL assertions and 83 Deno tests.

- Mobile #43 946b10d: 36 suites/501 existing tests passed; three targeted regressions failed on 2026-11-12.



## Dependency order



T02-T04 unblock T01 and policy-dependent schema. T05/T16/T26/T29 documentation are independent safe increments. T06-T09 precede T11/T20; T03/T14/T15 precede live plant integration. T17-T19 can be fixed now by Benjamin. T27-T28 gate all hosted claims. T23 is Ryan-owned integration, not an instruction to auto-merge. T32-T33 are completion evidence, not substitutes for earlier tests.



## Current implementation increment

2026-12-11, PR #44 commits 0c8b619..HEAD: T24 local replay restored (GitHub Codespace),
T16 acknowledgement edge-case tests, T12 parallel-session tests (decision-free parts),
T13 request deadline and optional rate-limit mechanism, T05 contract candidate.2, T26
documentation and the [proposed issues](proposed-issues.md) draft. No migration added;
no app code, deployed configuration or cloud resource changed. Values PENDING T02-T04
stay unset or disabled. Pinned-tool results: Deno 122/122, pgTAP 87/87, concurrency 29/29.

Previous increment (2026-11-15): candidate machine-readable contract/fixtures,
acknowledgement validation, authorization/decision matrix and deployment readiness.

## T01 - Accept the shared backend contract

**Owner:** Andrew | **Phase:** 1 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Ryan, Benjamin, Nathan

**Evidence:** docs/libep-backend-contract-proposal.md; #34 change request remains active.

**Required changes:** Reconcile catch/effort, GPS/no-fix, raw timestamps, whole-kg candidate, zero catches and fisher/device/trip/receiving relationships. Record accepted versus proposed rules.

**Files affected:** contract/v1/; docs/backend-contract-review.md

**Dependencies:** T02-T04

**Test strategy / definition of done:** Ryan, Benjamin and Nathan record decisions; fixture/validator examples agree with the accepted version.



## T02 - Decide device and data-access policy

**Owner:** Ryan | **Phase:** 1 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Andrew, Benjamin

**Evidence:** docs/setup/atomic-sync.md: enrolment pending Ryan; candidate one-fisher/vessel mapping.

**Required changes:** Approve enrolment proof, administrator bootstrap, assignment, renewal, revocation, replacement-phone recovery and read scopes. Decide device retention/encryption/export needs.

**Files affected:** docs/backend-contract-review.md; docs/decisions/

**Dependencies:** None

**Test strategy / definition of done:** An actor/action/scope matrix and recovery scenarios are approved before dependent code is enabled.



## T03 - Decide correction, closure and plant rules

**Owner:** Ryan | **Phase:** 1 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Andrew, Benjamin, Nathan

**Evidence:** Correction writes disabled; late catches rejected conservatively; plant contract absent.

**Required changes:** Decide correction actors/approval, stale chains, late catches, catch_ids meaning, review statuses, per-catch versus trip/species weighing, settlement and receipts.

**Files affected:** docs/backend-contract-review.md

**Dependencies:** None

**Test strategy / definition of done:** Each decision names its owner and approved example; Nathan and Benjamin confirm app compatibility.



## T04 - Approve references and operational targets

**Owner:** Ryan | **Phase:** 1 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Andrew, Benjamin, Nathan

**Evidence:** Only synthetic references; no accepted factors, limits, retention or field-test targets.

**Required changes:** Identify authoritative species, vessels, fishers and landing sites; approve factor provenance, request limits, retention, reliability and pilot criteria.

**Files affected:** docs/backend-contract-review.md; docs/backend-deployment-readiness.md

**Dependencies:** None

**Test strategy / definition of done:** Reference sources and measured acceptance targets are recorded; no invented operational values.



## T05 - Publish machine-readable contract and examples

**Owner:** Andrew | **Phase:** 1 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Benjamin, Nathan

**Evidence:** Commit a855ab3. 2026-12-11: OpenAPI bumped to 1.0.0-candidate.2 (still candidate) with a 429 + Retry-After, 413/503 response examples (body_too_large, rate_limited, request_deadline_exceeded, sync_unavailable, sync_not_enabled) and runtime configuration names. contract_examples_test.ts now checks every published response example against the JSON Schema and checks that the real handler returns exactly those bodies and headers. Request shapes and fixtures are unchanged (tasks 2-4 changed no request shape). Mobile #43 946b10d buildBatch check PASS. Deno 122/122. Acceptance still needs T01.

**Required changes:** Maintain versioned OpenAPI/JSON Schema, valid/invalid fixtures, support matrix and error/retry instructions. Candidate remains distinct from approved policy.

**Files affected:** contract/; supabase/functions/_shared/contract_examples_test.ts

**Dependencies:** T01 for acceptance

**Test strategy / definition of done:** Schema examples and actual validator agree in CI; consumers can see which kinds persist and which are disabled.



## T06 - Complete identity lifecycle

**Owner:** Andrew | **Phase:** 2 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** 20261029103753_device_scope.sql contains private candidate tables, no enrolment adapter.

**Required changes:** Implement approved administrator/device provisioning, renewal/revocation and recovery through controlled single-write-path operations. Preserve old assignments.

**Files affected:** supabase/migrations/ (new only); supabase/functions/

**Dependencies:** T02

**Test strategy / definition of done:** Tests reject cross-fisher/device operations, revoked credentials and unauthorized administration; approved recovery preserves history.



## T07 - Import references and expose scoped bootstrap

**Owner:** Andrew | **Phase:** 2 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Benjamin

**Evidence:** Minimal fishers/vessels/landing_sites/species tables; seed.sql contains no real data.

**Required changes:** Validate authoritative imports and versioned bootstrap; keep synthetic fixture identities out of hosted services.

**Files affected:** supabase/migrations/ (new only); supabase/functions/

**Dependencies:** T02,T04

**Test strategy / definition of done:** Import validation, unknown references, bootstrap scoping and repeat import behavior pass tests.



## T08 - Persist immutable corrections

**Owner:** Andrew | **Phase:** 4 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** Validator accepts correction shape; RPC returns record_kind_not_enabled.

**Required changes:** Add approved correction ledger, chain/predecessor checks, permissions, closure rules and durable replay behavior.

**Files affected:** supabase/migrations/ (new only); supabase/tests/; supabase/functions/

**Dependencies:** T03

**Test strategy / definition of done:** Concurrent/stale corrections, forbidden actors, retries and atomic rollback tested; original catches never change.



## T09 - Provide authorised effective read model

**Owner:** Andrew | **Phase:** 2 | **Priority:** P1 | **Status:** Not implemented

**Collaborators:** Nathan, Benjamin

**Evidence:** No v_catches_effective or application read endpoints in #44.

**Required changes:** Implement effective reads using approved correction precedence and role/device scopes; enforce grants/RLS and view security.

**Files affected:** supabase/migrations/ (new only); supabase/tests/

**Dependencies:** T02,T08

**Test strategy / definition of done:** Unauthorised callers cannot read rows; allowed callers see original/effective values and history consistently.



## T10 - Complete reconciliation and conversion reporting

**Owner:** Andrew | **Phase:** 4 | **Priority:** P2 | **Status:** Blocked by product decisions

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** species_freetext exists in draft; kg_from_factor is arithmetic only.

**Required changes:** Add reconciliation workflow, versioned source-backed factors, v_catch_kg and v_reconciliation_queue; preserve unknown and partial totals.

**Files affected:** supabase/migrations/ (new only); supabase/tests/

**Dependencies:** T02,T04,T09

**Test strategy / definition of done:** Tests cover unmatched names, factor provenance/applicability, missing factors and accurate partial reporting.



## T11 - Deliver incremental device feed

**Owner:** Andrew | **Phase:** 3 | **Priority:** P1 | **Status:** Not implemented

**Collaborators:** Benjamin, Nathan

**Evidence:** Mobile queue.applyFeed exists; backend feed does not.

**Required changes:** Provide authorised stable-cursor updates for acknowledgements, effective records, approved review events and plant weights.

**Files affected:** supabase/functions/; supabase/migrations/ (new only); contract/

**Dependencies:** T02,T09; T15 for plant events

**Test strategy / definition of done:** Pagination/replay cannot lose or expose records; scope changes and duplicate feed consumption are tested.



## T12 - Verify atomic persistence under concurrency

**Owner:** Andrew | **Phase:** 3 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Benjamin

**Evidence:** Commit 5fa355b. 2026-12-11: scripts/ci/check-sync-concurrency.sh runs real parallel psql sessions on the local stack: (a) 4 concurrent identical batches and a cross-device same-ID race persist once; (b) conflicting contents give one 200 and one 409 id_conflict, no overwrite; (c) revocation-first, batch-first and 5 simultaneous races are all-or-nothing; (d) a resend after a lost ack, or racing the uncommitted original, returns already_present with stored rows unchanged. 29/29 checks, 3 consecutive runs, cleans up its own rows; wired into the Database workflow. Late catch after close is PENDING T03, so the task stays partial.

**Required changes:** Add parallel-session collision/revocation and lost-ack tests; implement late-catch changes only after approval.

**Files affected:** supabase/tests/; scripts/; new migration only if required

**Dependencies:** T03,T24

**Test strategy / definition of done:** Same-ID concurrent requests persist once; changed contents fail; revocation ordering and full rollback are demonstrated.



## T13 - Finish request resource controls

**Owner:** Andrew | **Phase:** 3 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** Commit 4889102. 2026-12-11: mechanism only. LIBEP_SYNC_REQUEST_DEADLINE_MS (required) bounds the credential check, body read, validation and commit and also fires on client disconnect; stalled bodies and upstreams are cancelled; no commit starts after the deadline (503 request_deadline_exceeded, nothing written); a deadline during commit is 503 sync_unavailable (unknown outcome). Optional per-device fixed-window limiter, off by default (LIBEP_SYNC_RATE_LIMIT), returns 429 rate_limited with Retry-After. 12 tests in sync-batch/resource_controls_test.ts cover a stalled body, stalled upstreams, oversize requests with no commit, and 429 when enabled; 2 mutation checks caught. Documented in OpenAPI and contract/README. Deno 120/120, pgTAP 87/87, T12 29/29. Deadline and limit values plus a shared limiter are PENDING T04.

**Required changes:** Add configurable request deadline/cancellation and agreed rate-limit enforcement, with documented recoverable responses.

**Files affected:** supabase/functions/; contract/; tests

**Dependencies:** T04

**Test strategy / definition of done:** Stalled bodies/upstreams terminate; oversize requests cannot commit; rate limits and retry instructions are tested.



## T14 - Enable an approved browser integration path

**Owner:** Andrew | **Phase:** 3 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Nathan

**Evidence:** handler.ts rejects every Origin header.

**Required changes:** Agree allowed origins/CORS or a trusted dashboard server adapter; retain sync-batch as the only mutation path.

**Files affected:** supabase/functions/sync-batch/; contract/

**Dependencies:** T02,T03; Nathan architecture

**Test strategy / definition of done:** Allowed dashboard calls succeed, unapproved origins fail and preflight/auth cases are tested.



## T15 - Build minimal plant receiving backend

**Owner:** Andrew | **Phase:** 4 | **Priority:** P1 | **Status:** Blocked by product decisions

**Collaborators:** Nathan, Benjamin

**Evidence:** No plant ledger, weighing persistence or receiving receipt implementation.

**Required changes:** Add approved receiving linkage, exact decimal weights/discrepancies, staff permissions, receipt records and feed integration.

**Files affected:** supabase/migrations/ (new only); supabase/functions/; contract/

**Dependencies:** T03,T06,T09,T14

**Test strategy / definition of done:** Retries do not duplicate weights/receipts; approved permissions and phone-to-plant round trip pass.



## T16 - Guard durable acknowledgement replies

**Owner:** Andrew | **Phase:** 3 | **Priority:** P1 | **Status:** Awaiting independent review

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** Commit 2a757e8. 2026-12-11: guard reviewed against the SQL reply shapes; no defect found. Added sync-batch/commit_reply_test.ts (4 focused tests) and 3 handler/adapter tests: repeated-ID multiplicity, foreign IDs, unknown RPC statuses, malformed entries/envelopes, all 503 retryable with no acknowledgements; reordered results and canonical UUID case still accepted. Each of 4 guard mutations fails 2+ tests. Full suite 108/108 Deno, 87/87 pgTAP. Needs an independent reviewer.

**Required changes:** Reject incomplete, foreign, duplicate-count or malformed acknowledgements; preserve legitimate repeated IDs and canonical UUID casing.

**Files affected:** supabase/functions/sync-batch/commit_reply.ts; handler.ts; handler_test.ts

**Dependencies:** Independent of product decisions

**Test strategy / definition of done:** Focused tests and CI pass; malformed replies return safe retryable 503 with no acknowledgements; independent review complete.



## T17 - Fix unsent corrections shown as sent

**Owner:** Benjamin | **Phase:** 7 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** PR #31; repository.ts joins original sync state. Targeted regression fails.

**Required changes:** Derive displayed sync state from the effective correction and its actual acknowledgement.

**Files affected:** apps/logbook/src/data/repository.ts; mobile tests

**Dependencies:** None

**Test strategy / definition of done:** Unsent correction remains unsent even when original catch is acknowledged; retry/ack updates state correctly.



## T18 - Preserve plant weight decimals

**Owner:** Benjamin | **Phase:** 7 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** PR #37; format.ts renders 15.4 as 15. Targeted regression fails.

**Required changes:** Separate whole-kg captain formatting from decimal plant weights and signed discrepancies.

**Files affected:** apps/logbook/src/ui/format.ts; entry detail tests

**Dependencies:** None

**Test strategy / definition of done:** 15.4 remains 15.4 and +0.4 remains visible; captain-estimate behavior stays intentional.



## T19 - Pause sync on blocked authentication/access

**Owner:** Benjamin | **Phase:** 7 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** None required for implementation; independent reviewer required.

**Evidence:** PR #40; SyncLoop schedules another attempt after blocked outcome. Targeted regression fails.

**Required changes:** Stop automatic retries on 400/401/403; retain queue; resume explicitly after recovery.

**Files affected:** apps/logbook/src/data/sync/SyncLoop.tsx; mobile tests

**Dependencies:** None

**Test strategy / definition of done:** Fake-timer tests show one blocked attempt and successful explicit resume; transient retries still back off.



## T20 - Connect real mobile transport and feed

**Owner:** Benjamin | **Phase:** 7 | **Priority:** P1 | **Status:** Not implemented

**Collaborators:** Andrew

**Evidence:** App.tsx uses development mock or null transport; no hosted HTTP adapter.

**Required changes:** Add authenticated HTTP transport, credential renewal, bootstrap/feed consumption and hosted fixture isolation.

**Files affected:** apps/logbook/src/data/sync/; App.tsx; mobile tests

**Dependencies:** T01,T06,T07,T11,T19,T27

**Test strategy / definition of done:** A provisioned staging device sends/reads a real trip; no service-role key or development identity reaches hosted traffic.



## T21 - Handle atomic failures and dependencies

**Owner:** Benjamin | **Phase:** 7 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Andrew

**Evidence:** queue.ts holds only identified rows after 409/422; related records may remain pending.

**Required changes:** Apply dependency-aware holds/splitting and explicit recovery; never drop or rewrite corrections to fit unsupported storage.

**Files affected:** apps/logbook/src/data/sync/queue.ts; mobile tests

**Dependencies:** T01,T08

**Test strategy / definition of done:** Fail one record, retain every row, hold dependent records, retry independent records without loss/duplicate writes.



## T22 - Build minimal receiving dashboard

**Owner:** Nathan | **Phase:** 7 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Andrew, Ryan

**Evidence:** 2026-12-11: Nathan pushed a scaffold on feat/plant-dashboard-scaffold (bc6bf60, 2026-11-19) with no PR yet. Receiving, weighing and receipt screens are not built.

**Required changes:** Build staff receiving/weight/receipt/operational screens against approved adapters; use mocks until backend ready.

**Files affected:** apps/plant-dashboard/

**Dependencies:** T01,T03; T14-T15 for live integration

**Test strategy / definition of done:** Authorised staff receive/weigh/receipt a catch; denied roles, decimal values and duplicate submissions are covered.



## T23 - Review and integrate current PR stack

**Owner:** Ryan | **Phase:** 5 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Andrew, Benjamin

**Evidence:** 2026-12-11: #18/#20/#26/#29/#30 merged; #22/#24 closed. #44 is open, not a draft, review required. #31/#34/#37/#40 have changes requested; #43 needs review.

**Required changes:** Use current dependency order, independently review backend and fixed mobile heads; merge only approved versions. Do not replay old foundation sequence.

**Files affected:** GitHub PRs #31-44; Develop

**Dependencies:** T16-T19; applicable decisions

**Test strategy / definition of done:** No duplicated migration/overwritten teammate code; checks pass and independent reviews precede Ryan merges.



## T24 - Restore local database replay capability

**Owner:** Andrew | **Phase:** 5 | **Priority:** P1 | **Status:** Complete and verified

**Collaborators:** Benjamin

**Evidence:** Commit 0c8b619. 2026-12-11: clean replay of all 5 migrations and 87/87 pgTAP assertions on PR #44 at 2a7160f in a 2-core GitHub Codespace (Docker 29.9.2-2, Supabase CLI 2.116.0, Postgres 17.6.1.165, Deno 2.9.6; no project linked). check-backend-tools.sh now enforces the CI version pins. Andrew's Mac still lacks Docker. Versions are in docs/setup/backend-development.md.

**Required changes:** Use a permitted Docker-capable development machine and pinned Supabase CLI; replay migrations and pgTAP locally.

**Files affected:** scripts/check-backend-tools.sh; docs/setup/backend-development.md

**Dependencies:** Docker-capable environment

**Test strategy / definition of done:** Fresh clean-local replay and SQL tests pass with exact commit/tool versions; never reset a linked database.



## T25 - Make backend/app CI enforceable

**Owner:** Benjamin | **Phase:** 5 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Andrew, Ryan

**Evidence:** Rulesets require one approval and only PR naming check; database/apps checks advisory.

**Required changes:** Prepare stable always-reported app gate; agree required checks with Ryan. Change live protections only after approval.

**Files affected:** .github/workflows/; scripts/setup-rulesets.ps1

**Dependencies:** Ryan approval before ruleset mutation

**Test strategy / definition of done:** Unrelated PRs report stable gates; failing backend/app tests prevent merge once approved enforcement is applied.



## T26 - Repair task/status documentation

**Owner:** Andrew | **Phase:** 5 | **Priority:** P2 | **Status:** Partially implemented

**Collaborators:** Ryan

**Evidence:** 2026-12-11: README, phase-status, backend-handoff, backend-progress-explained and this register updated to the verified PR/branch state. Issue list drafted in docs/proposed-issues.md (not created on GitHub). Ryan still needs to review it, and owners/milestones need setting on GitHub.

**Required changes:** Maintain current inventory and file evidence; reopen/create remaining tasks after review, assign owners and milestones; correct contradictory status text.

**Files affected:** docs/backend-task-register.json; docs/backend-task-register.md; README.md; status docs

**Dependencies:** Ryan review for team schedule

**Test strategy / definition of done:** Every remaining task has owner/dependency/test/done criteria; completed helper work is not labelled a complete product.



## T27 - Identify and access the existing LIBEP project

**Owner:** Benjamin | **Phase:** 6 | **Priority:** P1 | **Status:** Requires cloud access to verify

**Collaborators:** Ryan, Andrew

**Evidence:** User confirms separate team account; current connector is unrelated Fuelora.

**Required changes:** Coordinate with Ryan to record existing project ref, organisation owner, environments and access; do not create another project.

**Files affected:** docs/backend-deployment-readiness.md; secure team configuration

**Dependencies:** Existing account owner access

**Test strategy / definition of done:** Andrew and Benjamin verify intended project identity and permissions without exposing credentials.



## T28 - Audit actual hosted schema and security

**Owner:** Andrew | **Phase:** 6 | **Priority:** P1 | **Status:** Requires cloud access to verify

**Collaborators:** Benjamin

**Evidence:** No LIBEP hosted tables/functions/advisories inspected.

**Required changes:** Compare migration history and SQL objects; inspect RLS/grants, privileged functions, Auth/gateway, deployed versions, logs and advisers.

**Files affected:** docs/backend-deployment-readiness.md; future audit evidence

**Dependencies:** T27

**Test strategy / definition of done:** Applied/pending/drift matrix and security findings are evidenced; findings become owner-assigned tasks.



## T29 - Prepare reviewed deployment and forward recovery

**Owner:** Andrew | **Phase:** 6 | **Priority:** P1 | **Status:** Partially implemented

**Collaborators:** Benjamin

**Evidence:** config.toml exists; this increment adds readiness/runbook documentation; no deployment workflow.

**Required changes:** Inventory secret names; pin CLI; document schema/API compatibility, disabled-first staging, explicit release approval and forward-fix recovery.

**Files affected:** docs/backend-deployment-readiness.md; supabase/config.toml; future approved workflow

**Dependencies:** T27,T28; architecture review

**Test strategy / definition of done:** Andrew/Benjamin review target/versions/gates; staging rehearsal later proves function+migration procedure. No automatic live changes.



## T30 - Implement sync observability

**Owner:** Andrew | **Phase:** 6 | **Priority:** P2 | **Status:** Not implemented

**Collaborators:** Benjamin

**Evidence:** Safe errors exist; metrics, alert ownership and log retention absent.

**Required changes:** Specify/implement redacted failure/latency/denial monitoring and agreed alerts; exclude tokens and raw catch/location payloads.

**Files affected:** supabase/functions/; docs/backend-deployment-readiness.md

**Dependencies:** T04,T27; monitoring architecture

**Test strategy / definition of done:** Test outage/auth failure produces actionable redacted diagnostics and an agreed alert path.



## T31 - Verify backups, restore and outage recovery

**Owner:** Benjamin | **Phase:** 6 | **Priority:** P1 | **Status:** Requires cloud access to verify

**Collaborators:** Andrew

**Evidence:** Hosted backup plan and restore capability not inspected; no recovery rehearsal.

**Required changes:** Agree recovery objectives; verify existing backup capability and rehearse restore in an approved isolated target without creating resources automatically.

**Files affected:** docs/backend-deployment-readiness.md; recovery evidence

**Dependencies:** T04,T27; explicit live-resource approval

**Test strategy / definition of done:** Timed restore and delayed-sync replay preserve data and IDs; limitations and operator responsibilities documented.



## T32 - Prove end-to-end integration

**Owner:** Andrew | **Phase:** 7 | **Priority:** P1 | **Status:** Awaiting verification

**Collaborators:** Benjamin, Nathan

**Evidence:** No real-device/hosted/plant acceptance run; passing unit tests do not cover it.

**Required changes:** Coordinate synthetic staging accounts and offline catch -> secure sync -> persist once -> scoped read -> approved correction -> receiving/receipt journey.

**Files affected:** docs/backend-deployment-readiness.md; integration tests

**Dependencies:** T06-T15,T17-T22,T27

**Test strategy / definition of done:** Recorded device/server evidence covers lost response, outage, duplicates, permissions, corrections and plant decimals.



## T33 - Prepare distribution and field acceptance

**Owner:** Benjamin | **Phase:** 7 | **Priority:** P2 | **Status:** Not implemented

**Collaborators:** Ryan, Andrew

**Evidence:** Roadmap lacks confirmed build distribution, landing site/date and pilot criteria.

**Required changes:** Prepare approved phone builds, installation/update/recovery procedure and field-test plan with Ryan.

**Files affected:** apps/logbook/ build configuration; release/field runbook

**Dependencies:** T04,T32; Ryan pilot approval

**Test strategy / definition of done:** Real phones install/update and pass agreed offline field scenarios; no claim of field readiness from simulator tests.
