# Backend deployment readiness and infrastructure gaps

Prepared 2026-11-15. Owners: Andrew (backend/security/API), Benjamin
(operations/connectivity/recovery); Ryan approves product/release decisions.
This is a preparation/runbook document, not deployment authorisation.

## Existing environment and evidence

The owner confirms LIBEP already has a Supabase project in a separate team account.
Do not create another project. The currently connected account exposes Fuelora,
which is unrelated and must not be used. Project reference, organisation owner,
region, plan, staging/production separation and operator access remain unverified.
Benjamin coordinates T27 with Ryan/the actual account holder; Andrew performs T28
once access exists. Do not request credentials in chat or commit them.

Repository facts: `supabase/config.toml` has local project_id `liebp-platform`
and `verify_jwt = true` for sync-batch. This is not a hosted project reference.
GitHub has no recorded deployments, configured environments or repository Actions
secrets at the audit snapshot; this does not exclude externally managed deployment.
`main` has foundations only; `Develop` has helper migrations; #44 has five total
migration files and disabled application intake. Actual applied history is unknown.

AWS, local site server, scales/conveyors/imaging and equipment protocols remain
later work under ADR 0003. Keep `infra/` empty; first confirm equipment, connectivity,
operators and recovery requirements with the plant team. No resources or billing
changes are part of this increment.

## Configuration inventory (names only)

| Name | Consumer / sensitivity | Required decision or check |
|---|---|---|
| SUPABASE_URL | Server runtime project address | Verify exact LIBEP target; no fallback to connected Fuelora |
| SUPABASE_SERVICE_ROLE_KEY | Secret, server runtime only | Secure environment injection; never an app/fixture/Git value |
| LIBEP_SYNC_ENABLED | Server feature switch | Disabled by default; approval and staging gates before enablement |
| LIBEP_SYNC_MAX_BYTES | Server request byte limit | Explicit positive integer; Andrew/product approve value |
| LIBEP_SYNC_MAX_RECORDS | Server batch record limit | Explicit positive integer; align mobile splitting |
| LIBEP_SYNC_MAX_CREW | Server validation ceiling | Explicit positive integer; product decision |
| LIBEP_SYNC_TIMEOUT_MS | Server upstream timeout per call | Explicit positive integer |
| LIBEP_SYNC_REQUEST_DEADLINE_MS | Server whole-request deadline, including body read | Explicit positive integer; required when enabled; value PENDING T04 |
| LIBEP_SYNC_RATE_LIMIT | Optional limiter switch: off (default) or on | Leave off until T04 approves limits and the shared-limiter approach |
| LIBEP_SYNC_RATE_LIMIT_MAX_REQUESTS / _WINDOW_MS | Limiter numbers, only when on | PENDING T04; never guess |
| SUPABASE_ACCESS_TOKEN | Secret, approved deployment operator/CI only | Access to intended existing account; least privilege and rotation |
| SUPABASE_DB_PASSWORD | Secret, operator database connection if needed | Existing project's secure secret store; never print or version |
| SUPABASE_PROJECT_ID | Proposed CI target identifier, not currently wired | Populate only after target verification and workflow review |

Do not populate guessed values. Runtime URL/service credentials are read by the
existing adapter. Device bearer tokens are provisioned separately under the
pending enrolment decision; neither app gets the service-role credential.
Client publishable-key/URL names await the app owners' transport implementation.

## Pinned tools and version compatibility

CI pins Supabase CLI 2.116.0 and Deno 2.9.6. Retain those for this increment.
Before using a different CLI, read its `--help` and verify commands in an isolated
local setup. Current upstream CLI v3 changes targeting and hosted confirmation
behavior; do not silently upgrade the deployment runbook or CI.
Sources: [Supabase CLI v3 change notice](https://supabase.com/changelog/supabase-cli-v3)
and [Edge Function deployment documentation](https://supabase.com/docs/guides/functions/deploy).

## Local verification (does not authorise hosted writes)

From the intended checkout, with the pinned tools:

```sh
bash scripts/check-backend-tools.sh
bash scripts/ci/check-backend.sh
supabase db start
supabase db reset --local
supabase test db --local
```

Only run the database steps with a running local Docker daemon. Andrew's
Mac lacks Docker; a GitHub Codespace replay passed on 2026-12-11 (T24).
Do not replace this with a linked reset. No hosted reference is needed for local
unit tests. Existing pgTAP fixtures exercise synthetic Auth/device state inside
transactions; they are not a production enrolment procedure.

For HTTP rehearsal, inspect `supabase functions serve --help`, start the local
stack and serve `sync-batch` using an ignored local environment file. The expected
local path is `/functions/v1/sync-batch`. Keep gateway JWT verification enabled.
A real authenticated end-to-end local rehearsal needs an agreed test-account
provisioning procedure: that remains blocked by T02/T06. Injected handler tests
are not a substitute. Do not add a public bypass or seed hosted administrators.

## Deployment gates and operator procedure

No deployment workflow is enabled by this document. Andrew and Benjamin must
review the architecture before adding one. Never run a hosted command just because
an example appears in documentation.

1. **Identify target:** independently confirm the existing LIBEP project reference,
   account owner, environment purpose and operator permission. Record a non-secret
   environment manifest. Verify no unrelated account is selected.
2. **Audit drift:** list applied migrations and compare checksums/order with the
   reviewed commit; inspect real constraints, triggers, grants/RLS, exposed schemas,
   function definitions and advisors. Stop on unexpected drift; do not overwrite it.
3. **Approve compatibility:** contract version and supported kinds match both apps;
   device enrolment, corrections, browser access and reference imports are resolved
   or deliberately excluded. Mobile fixes T17-T19 and dependency holds are required.
4. **Verify build:** fresh pinned Deno and migration replay/pgTAP, contract examples,
   concurrency and security tests. Record commit, tool versions and results.
5. **Rehearse staging:** use only an existing approved isolated environment. Obtain
   explicit approval for its mutations. Inspect CLI help for `migration list`,
   `db push` and `functions deploy`; review exact target/changes before executing.
   Schema additions precede compatible function deployment. Existing migrations
   are immutable. Function bundle entry point is `supabase/functions/sync-batch/index.ts`;
   deploy only that reviewed function, with gateway JWT verification retained.
6. **Keep disabled initially:** validate configuration and project identity before
   enablement. When explicitly approved, test valid/invalid/revoked devices, raw
   gateway response shapes, unknown commit outcome, RLS isolation and feed behavior.
7. **Release:** Ryan merges approved work into Develop; a reviewed release PR moves
   Develop to main by merge commit. Hosted migration/function deployment requires
   explicit approval for the target and commands. Do not deploy this draft.
8. **Record result:** deployed commit/function version, migration versions, verified
   project/environment, smoke results and recovery owner. Never log secret values.

The repo instruction requires an explicit request for `supabase db push` and
forbids linked resets. No automatic database deployment or broad `config push`
is authorised. Browser origins and Auth settings are live policies; changes need
review and approval, not assumptions from the candidate schema.

## Recovery strategy

Prefer a new forward migration for a database defect; do not edit applied files
or delete original catch history. A function rollback is possible only if its old
contract remains compatible with the migrated schema. Disabling intake stops new
attempts but does not prove an in-flight transaction failed: devices retain stable
IDs and replay them safely after recovery.

Benjamin verifies actual backup availability, retention, restoration permissions,
recovery time/data-loss targets and an approved isolated restore destination.
These are unknown until account access and architecture review. No new project,
backup subscription or restore is implied. Rehearse recovery before field release;
a backup setting without a successful restore test is not verified recovery.

## Monitoring requirements

Andrew specifies: request count/latency, success/duplicate/conflict/rejection rates,
Auth/device denials, timeout/503/429 rates, database errors, queue lag and health.
Benjamin agrees operators, alert channels, thresholds and outage response with
Ryan. No numerical target is invented here. Exclude tokens, credentials, raw catch
payloads and GPS from logs; agree pseudonymous correlation, access and retention.
Do not add external telemetry services or cost until reviewed.

## Integration and outage evidence plan

| Scenario | Lead | Required evidence |
|---|---|---|
| Offline entry, reconnect, lost acknowledgement | Benjamin; Andrew verifies server | Original ID persists once; queue clears only on valid durable acknowledgement |
| Bad/expired/revoked credentials, wrong scope | Andrew + Benjamin | No unauthorized writes/reads; explicit recovery resumes safely |
| Bad record in atomic batch; dependent correction | Andrew + Benjamin | Full rollback; all local rows preserved; dependency-aware retry |
| Concurrent IDs, revocation, stale corrections | Andrew | Parallel sessions show approved serialization/conflict semantics |
| Scoped bootstrap/feed pagination | Andrew + app owners | No omitted/cross-scope rows; stable replay and cursor behavior |
| Decimal receiving, duplicate receipt, staff denial | Nathan + Andrew | Correct approved weights/receipts and permissions across both apps |
| Database/network outage and recovery | Benjamin + Andrew | Safe errors, bounded retry, no leaked secrets; no lost/duplicate accepted records |
| Backup restore | Benjamin | Approved isolated restore and integrity checks with measured recovery time |
| Real-phone field installation/update | Benjamin + Ryan | Agreed pilot hardware/site criteria met and limitations recorded |

Tasks/owners/dependencies are in `backend-task-register.md`. Cloud execution waits
for the separate architecture discussion; backend-only contract/testing work can proceed.
