# Backend phase status

Updated 2026-12-11. Uses Andrew's seven-phase completion plan; previous helper
phases are not whole-product completion. Details and owners:
[task register](backend-task-register.md).

| Phase | Already complete | Incomplete / blocked |
|---|---|---|
| 1 Contract | Published proposal; versioned candidate OpenAPI/JSON Schema (`1.0.0-candidate.2`) with request and response examples proven against the real validator and handler (T05) | Joint acceptance of device/read scopes, effort, corrections, reference and plant policy (T01-T04) |
| 2 Database | Merged UUID/immutable/conversion helpers; candidate private tables and guards in open PR #44; clean local replay verified 2026-12-11 (T24) | Enrolment/reference imports, correction tables, authorised read views (T06-T09) |
| 3 Sync | Authenticated atomic three-kind intake (disabled); acknowledgement guard with edge-case tests (T16, awaiting independent review); parallel-session evidence for duplicates, conflicts, revocation and lost acks (T12 partial); request deadline and optional limiter mechanism (T13 partial) | Late-catch policy (T03), approved deadline/limit values and shared limiter (T04), browser path and feed (T11, T14); real integration |
| 4 Corrections/reporting | Shape validation, free-text side rows and arithmetic helper | Correction persistence/permissions, effective views, reconciliation/factors, receiving/receipts (T08-T10, T15) |
| 5 Review/integration | #18/#20/#26/#29/#30 merged; #22/#24 closed after consolidation; local replay restored (T24) | #44 independent review; mobile fixes T17-T19; stable CI enforcement (T25); issue creation after Ryan reviews [proposed issues](proposed-issues.md) (T26) |
| 6 Cloud preparation | Runtime configuration names; readiness/recovery runbook | Existing separate-account access and live audit; approved deployment/monitoring/backup verification (T27-T31) |
| 7 End-to-end | Mobile existing suite and payload compatibility check (passes against #43 `946b10d`) | Three mobile defects, real transport/feed, dashboard (scaffold only), outage/correction/plant tests and field acceptance (T17-T22, T32-T33) |

No whole phase is finished. No migration was added and no live resource changed.
Hosted project existence is user-confirmed; configuration, security and deployed
versions still need access to verify. No new project.

Use [implementation notes](backend-sync-implementation.md) for verification and
[contract review](backend-contract-review.md) for unresolved decisions. Ryan merges
reviewed changes; production deployment remains separately authorised.
