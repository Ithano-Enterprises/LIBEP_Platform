# Backend progress explained

Updated 2026-11-15. The backend has useful tested parts, but the full application
journey is unfinished. The [task register](backend-task-register.md) is the detailed
owner-by-owner plan; [phase status](phase-status.md) records what remains incomplete.

## What works in code

Merged helpers validate record IDs, protect original rows, bound incoming JSON
and calculate conversions without guessing missing factors. Draft #44 can verify
an authenticated device and save a whole batch of trip starts, catches and closes
atomically. Retrying the same records does not overwrite them or duplicate them.
It also records unmatched species and computes trip totals. It remains a draft.

This increment adds a readable machine contract and examples that both app teams
can test against. It also refuses malformed database acknowledgements instead of
telling a phone that incomplete or unrelated results mean success.

## What is still missing

Device enrolment/recovery, correction storage, authorised reads, reference bootstrap,
server-to-phone feeds, plant weighing/receipts and operational safeguards need work.
Some require Ryan's product decisions. The hosted project exists in a separate
account, according to Andrew; we have not verified its configuration or deployments.

Benjamin's mobile features exist in open PRs, but real server transport is absent.
The three reproduced failures are unsent corrections labelled sent, rounded plant
weights and repeated sends after authentication fails. Nathan's dashboard is not
implemented in the inspected repository. These are separate owners' work, not
backend features to silently duplicate.

## What the tests prove

The audit reran 83 existing backend tests and 501 existing mobile tests successfully;
three focused mobile regressions still failed. Existing backend CI replayed the
migrations and passed 87 SQL assertions. This increment has additional tests; record
its exact result in the PR. Unit/CI tests do not prove live access, real-phone recovery
or a working plant round trip. Local database replay needs Docker, currently missing.

The next meaningful milestone is a provisioned device recording offline, uploading
securely, storing a record once and reading it back only to authorised users. Plant
receiving follows its separately approved contract. We do not rebuild working
helpers, merge teammates' work automatically or deploy without approval.
