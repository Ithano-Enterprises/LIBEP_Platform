# Database acceptance tests

Run `supabase test db --local` after replaying migrations on the local database.
CI runs these tests after a clean replay.

`ledger_invariants_test.sql` contains 16 pgTAP assertions covering the private
UUIDv4 domain and append-only trigger against a disposable fixture. Its explicit
service-role DML grants ensure rejection is caused by the trigger rather than
missing table privileges. Everything is rolled back at the end.

These are helper-invariant tests, not catches-schema acceptance tests. Add cases
for real authorization, correction, conversion and read-view behavior as the
accepted schema lands. Use separate sessions/integration tests for concurrency,
offline retries and interrupted network requests. A passing helper suite does
not verify an unimplemented sync endpoint or production table protection.

`kg_conversion_test.sql` adds 17 assertions for exact decimal arithmetic, unknown
inputs, rejected invalid factors and restricted direct execution. Fixtures are
synthetic and do not establish a valid field conversion or reporting policy.

`scripts/ci/check-sync-concurrency.sh` (T12) runs separate psql sessions against
the local stack to prove concurrent same-ID batches persist once, conflicting
contents yield one winner and a 409, revocation racing a batch is all-or-nothing,
and a resend after a lost acknowledgement returns `already_present` without
overwriting. pgTAP runs in one session, so it cannot show these races. The script
uses per-run synthetic IDs and removes its own rows at exit with the local
superuser, so later pgTAP runs start clean. Run it after `supabase db start`;
CI runs it after the pgTAP step. Late catches after close are not covered
(PENDING T03).
