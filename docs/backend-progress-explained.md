# Backend progress explained

Updated 2026-12-11. The backend has useful tested parts, but the full application
journey is unfinished. The [task register](backend-task-register.md) is the detailed
owner-by-owner plan; [phase status](phase-status.md) records what remains incomplete.

## What works in code

Merged helpers validate record IDs, protect original rows, bound incoming JSON
and calculate conversions without guessing missing factors. Open PR #44 can verify
an authenticated device and save a whole batch of trip starts, catches and closes
atomically. Retrying the same records does not overwrite them or duplicate them.
It also records unmatched species and computes trip totals. It is unmerged and switched off.

It publishes a readable machine contract that both app teams can test against, and
refuses malformed database acknowledgements instead of telling a phone that incomplete
or unrelated results mean success. Since 2026-12-11 it also stops a request that
stalls (slow upload or slow database) before anything is saved, can limit how often
one phone sends (switched off until Ryan sets the numbers), and has tests that send
the same records from several connections at once to prove each is stored once.

## What is still missing

Device enrolment/recovery, correction storage, authorised reads, reference bootstrap,
server-to-phone feeds, plant weighing/receipts and operational safeguards need work.
Some require Ryan's product decisions. The hosted project exists in a separate
account, according to Andrew; we have not verified its configuration or deployments.

Benjamin's mobile features exist in open PRs, but real server transport is absent.
The three reproduced failures are unsent corrections labelled sent, rounded plant
weights and repeated sends after authentication fails. Nathan has pushed a dashboard
scaffold (branch `feat/plant-dashboard-scaffold`, no PR yet); receiving screens are not
built. These are separate owners' work, not
backend features to silently duplicate.

## What the tests prove

On 2026-12-11 the backend passed 122 unit tests, 87 database assertions after a clean
rebuild of the database, and 29 checks that send records from several connections at
once (run in a GitHub Codespace, because Andrew's laptop has no Docker). The
2026-11-12 mobile audit passed 501 existing tests; three focused regressions failed.
None of these prove live access, real-phone recovery or a working plant round trip.

The next meaningful milestone is a provisioned device recording offline, uploading
securely, storing a record once and reading it back only to authorised users. Plant
receiving follows its separately approved contract. We do not rebuild working
helpers, merge teammates' work automatically or deploy without approval.
