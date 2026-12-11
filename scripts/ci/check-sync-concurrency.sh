#!/usr/bin/env bash
# T12: parallel-session tests for sync_logbook_batch against the LOCAL Supabase stack.
#
# Runs several independent psql sessions inside the local database container and
# proves, with real concurrent transactions:
#   a. the same batch / record ID sent concurrently persists exactly once;
#   b. the same ID with changed contents is rejected (one winner, one 409);
#   c. device revocation racing an in-flight batch: all-or-nothing either way;
#   d. a lost acknowledgement followed by a resend returns the original
#      acknowledgement and never overwrites stored rows.
# Late-catch-after-close behaviour is NOT tested or changed here (PENDING T03).
#
# Safety: only talks to the local container named supabase_db_*; never a linked or
# hosted database. Every ID is synthetic and unique to this run. Because ledger tables
# are append-only, the run's own rows are removed at exit by the local superuser with
# triggers bypassed (session_replication_role=replica), so later pgTAP runs start clean.
# Requires: docker with the local stack running (supabase db start), jq.
set -euo pipefail

docker_bin="${DOCKER_BIN:-docker}"
command -v jq >/dev/null || { echo "jq is required" >&2; exit 127; }
container="$("$docker_bin" ps --format '{{.Names}}' | grep '^supabase_db_' || true)"
if [ "$(printf '%s\n' "$container" | grep -c . || true)" != 1 ]; then
  echo "Expected exactly one running local supabase_db_* container; start it with 'supabase db start'." >&2
  exit 2
fi

work="$(mktemp -d)"
tag="$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')" # 8 hex chars, unique per run
lock_key=$((16#${tag:0:6}))
id() { printf '%s-0000-4000-8000-%012d' "$tag" "$1"; }
planned=0 failed=0

# psql NAME [USER]: one independent database session; SQL on stdin; tuples-only output.
psql_session() {
  "$docker_bin" exec -i -e PGAPPNAME="t12_${tag}_$1" "$container" \
    psql -U "${2:-postgres}" -d postgres -v ON_ERROR_STOP=1 -qAtX
}
ok() { # ok CONDITION_EXIT_CODE DESCRIPTION
  planned=$((planned + 1))
  if [ "$1" -eq 0 ]; then echo "ok $planned - $2"; else echo "not ok $planned - $2"; failed=$((failed + 1)); fi
}
check() { local desc="$1"; shift; if "$@" >/dev/null 2>&1; then ok 0 "$desc"; else ok 1 "$desc"; fi; }
sql() { psql_session "ctl_$RANDOM" <<<"$1"; }

cleanup() {
  psql_session cleanup supabase_admin >/dev/null 2>&1 <<SQL || echo "warning: cleanup failed; run 'supabase db reset --local'" >&2
set session_replication_role = replica;
create temp table run_devices as select id from libep_private.devices where id::text like '${tag}-%';
delete from libep_private.trip_closes where device_id in (select id from run_devices);
delete from libep_private.species_freetext where catch_id::text like '${tag}-%';
delete from libep_private.catches where device_id in (select id from run_devices);
delete from libep_private.trip_starts where device_id in (select id from run_devices);
delete from libep_private.sync_records where device_id in (select id from run_devices);
delete from libep_private.device_events where device_id in (select id from run_devices);
delete from libep_private.devices where id in (select id from run_devices);
delete from libep_private.landing_sites where id::text like '${tag}-%';
delete from libep_private.vessels where id::text like '${tag}-%';
delete from libep_private.fishers where id::text like '${tag}-%';
delete from auth.users where id::text like '${tag}-%';
SQL
  rm -rf "$work"
}
trap cleanup EXIT

# Synthetic provisioning for device slot N (IDs N*100+...). Test-only; not an enrolment flow.
provision() {
  local n=$1 base=$(($1 * 100))
  sql "
insert into auth.users(id) values('$(id $((base + 1)))'),('$(id $((base + 9)))');
insert into libep_private.fishers values('$(id $((base + 2)))');
insert into libep_private.vessels values('$(id $((base + 3)))');
insert into libep_private.landing_sites values('$(id $((base + 4)))');
insert into libep_private.devices(id,auth_user_id,fisher_id,vessel_id)
  values('$(id $((base + 5)))','$(id $((base + 1)))','$(id $((base + 2)))','$(id $((base + 3)))');
insert into libep_private.device_events(id,device_id,event_type,actor_auth_user_id)
  values('$(id $((base + 6)))','$(id $((base + 5)))','enabled','$(id $((base + 9)))');" >/dev/null
}
auth_user() { id $(($1 * 100 + 1)); }

# batch N [QUANTITY]: trip_start, catch and trip_close for device slot N (record IDs N*100+10..12).
batch() {
  local base=$(($1 * 100)) qty="${2:-15}"
  local dev trip catch close
  dev="$(id $((base + 5)))" trip="$(id $((base + 10)))" catch="$(id $((base + 11)))" close="$(id $((base + 12)))"
  jq -cn --arg dev "$dev" --arg trip "$trip" --arg catch "$catch" --arg close "$close" \
    --arg captain "$(id $((base + 2)))" --arg vessel "$(id $((base + 3)))" \
    --arg site "$(id $((base + 4)))" --arg qty "$qty" '[
  {kind:"trip_start",data:{id:$trip,device_id:$dev,recorded_at:"2026-10-28T06:00:00.000Z",
    device_clock_skew_ms:null,trip_id:$trip,captain_id:$captain,vessel_id:$vessel,
    crew_departed:3,departure_at:"2026-10-28T06:00:00.000Z"}},
  {kind:"catch",data:{id:$catch,device_id:$dev,recorded_at:"2026-10-28T07:00:00.000Z",
    device_clock_skew_ms:null,trip_id:$trip,captain_id:$captain,vessel_id:$vessel,
    species_id:null,species_local_name:"TEST ONLY",quantity:$qty,unit:"kg",tier:"S",
    hold_code:null,latitude:null,longitude:null,gps_accuracy_m:null,zone:null,season:null,
    water_temp_c:null,note:"TEST ONLY",short_ref:"T12"}},
  {kind:"trip_close",data:{id:$close,device_id:$dev,recorded_at:"2026-10-28T08:00:00.000Z",
    device_clock_skew_ms:null,trip_id:$trip,arrival_at:"2026-10-28T08:00:00.000Z",
    crew_returned:3,crew_change_reason:null,landing_site_id:$site,distance_km:null,
    catch_ids:[$catch],total_quantity:$qty,unit:"kg"}}]'
}

# Call the RPC exactly as the Edge Function does (service_role), optionally after a barrier.
rpc_sql() { # rpc_sql AUTH_USER BATCH_JSON
  printf "set role service_role;\nselect public.sync_logbook_batch('%s', \$json\$%s\$json\$::jsonb);\n" "$1" "$2"
}
barrier_wait_sql() { # silent: workers must print only their RPC reply
  printf 'do $b$ begin perform pg_advisory_lock_shared(%s); perform pg_advisory_unlock_shared(%s); end $b$;\n' "$lock_key" "$lock_key"
}
# Hold the barrier until N sessions are queued on it, then release them together.
start_barrier() {
  psql_session barrier >/dev/null <<SQL &
select pg_advisory_lock($lock_key);
do \$\$ declare deadline timestamptz := clock_timestamp() + interval '30 seconds'; begin
  loop
    exit when (select count(*) from pg_locks where locktype = 'advisory' and objid = $lock_key and not granted) >= $1;
    if clock_timestamp() > deadline then raise exception 'barrier timeout'; end if;
    perform pg_sleep(0.01);
  end loop; end \$\$;
select pg_advisory_unlock($lock_key);
SQL
  barrier_pid=$!
  # Wait until the barrier session actually holds the lock before starting workers.
  for _ in $(seq 300); do
    [ "$(sql "select count(*) from pg_locks where locktype='advisory' and objid=$lock_key and granted")" = 1 ] && return
    sleep 0.1
  done
  echo "barrier did not start" >&2; exit 1
}
# Wait (in SQL) until the named session is blocked on a lock.
wait_blocked_sql() {
  # reset role: service_role cannot see other sessions' wait state in pg_stat_activity.
  printf "reset role;\ndo \$\$ declare deadline timestamptz := clock_timestamp() + interval '30 seconds'; begin
  loop
    perform pg_stat_clear_snapshot(); -- activity is otherwise cached for the whole transaction
    exit when exists(select 1 from pg_stat_activity where application_name = 't12_%s_%s' and wait_event_type = 'Lock');
    if clock_timestamp() > deadline then raise exception 'session %s never blocked'; end if;
    perform pg_sleep(0.01);
  end loop; end \$\$;\n" "$tag" "$1" "$1"
}
# Wait (from bash) until the named session is parked inside its DO wait loop,
# i.e. it has already run everything before that point in its transaction.
wait_parked() {
  for _ in $(seq 300); do
    [ "$(sql "select count(*) from pg_stat_activity where application_name='t12_${tag}_$1' and query like 'do %'")" = 1 ] && return
    sleep 0.1
  done
  echo "session $1 never reached its wait point" >&2; exit 1
}
status_of() { jq -r '.status' "$1"; }
code_of() { jq -r '.body.error.code // empty' "$1"; }
rows_for() { # rows_for SLOT: committed rows across sync_records for this slot's three IDs
  local base=$(($1 * 100))
  sql "select count(*) from libep_private.sync_records where id in ('$(id $((base + 10)))','$(id $((base + 11)))','$(id $((base + 12)))')"
}
ledger_digest() { # stable digest of every stored row for slot N, including server timestamps
  local base=$(($1 * 100)) dev
  dev="$(id $((base + 5)))"
  sql "select md5(string_agg(t, '|' order by t)) from (
    select row_to_json(s)::text t from libep_private.sync_records s where device_id='$dev'
    union all select row_to_json(x)::text from libep_private.trip_starts x where device_id='$dev'
    union all select row_to_json(x)::text from libep_private.catches x where device_id='$dev'
    union all select row_to_json(x)::text from libep_private.trip_closes x where device_id='$dev'
    union all select row_to_json(x)::text from libep_private.species_freetext x where catch_id='$(id $((base + 11)))') r"
}

echo "# T12 concurrency run $tag on $container"

# ---------- a. same batch from 4 concurrent sessions persists exactly once ----------
provision 1
start_barrier 4
for w in 1 2 3 4; do
  { barrier_wait_sql; rpc_sql "$(auth_user 1)" "$(batch 1)"; } | psql_session "a$w" >"$work/a$w.json" &
  pids+=($!)
done
wait "${pids[@]}"; wait "$barrier_pid"; pids=()
all200=0; for w in 1 2 3 4; do [ "$(status_of "$work/a$w.json")" = 200 ] || all200=1; done
ok $all200 "a: 4 concurrent identical batches all return 200"
inserted="$(cat "$work"/a?.json | jq -s '[.[].body.results[] | select(.status == "inserted")] | length')"
present="$(cat "$work"/a?.json | jq -s '[.[].body.results[] | select(.status == "already_present")] | length')"
check "a: exactly one session inserted each of the 3 records (got $inserted)" test "$inserted" = 3
check "a: the other 9 acknowledgements are already_present (got $present)" test "$present" = 9
check "a: inserter acknowledged all 3 records in one session" \
  test "$(cat "$work"/a?.json | jq -s '[.[] | select(all(.body.results[]; .status == "inserted"))] | length')" = 1
check "a: 3 receipt rows persisted, not 12" test "$(rows_for 1)" = 3
check "a: 1 catch row persisted" test "$(sql "select count(*) from libep_private.catches where id='$(id 111)'")" = 1

# Cross-device collision on one record ID: not serialised by the device lock, so this
# exercises the ON CONFLICT race directly. One device wins; the other gets out-of-scope.
provision 2; provision 3
collide="$(batch 2 | jq -c --arg dev "$(id 305)" --arg cap "$(id 302)" --arg ves "$(id 303)" \
  '[.[0] | .data.device_id = $dev | .data.captain_id = $cap | .data.vessel_id = $ves]')"
start_barrier 2
{ barrier_wait_sql; rpc_sql "$(auth_user 2)" "$(batch 2 | jq -c '[.[0]]')"; } | psql_session a_dev2 >"$work/x2.json" &
p1=$!
{ barrier_wait_sql; rpc_sql "$(auth_user 3)" "$collide"; } | psql_session a_dev3 >"$work/x3.json" &
p2=$!
wait $p1 $p2 "$barrier_pid"
codes="$(printf '%s %s' "$(status_of "$work/x2.json")" "$(status_of "$work/x3.json")")"
check "a: same ID from two devices concurrently: one 200 and one 403 (got $codes)" \
  bash -c "[[ '$codes' == '200 403' || '$codes' == '403 200' ]]"
check "a: the losing device gets record_out_of_scope" \
  bash -c "grep -q record_out_of_scope '$work/x2.json' '$work/x3.json'"
check "a: colliding ID persisted once" \
  test "$(sql "select count(*) from libep_private.sync_records where id='$(id 210)'")" = 1

# ---------- b. same IDs with changed contents, concurrently: one winner, one 409 ----------
provision 4
start_barrier 2
{ barrier_wait_sql; rpc_sql "$(auth_user 4)" "$(batch 4 15)"; } | psql_session b15 >"$work/b15.json" &
p1=$!
{ barrier_wait_sql; rpc_sql "$(auth_user 4)" "$(batch 4 16)"; } | psql_session b16 >"$work/b16.json" &
p2=$!
wait $p1 $p2 "$barrier_pid"
s15="$(status_of "$work/b15.json")" s16="$(status_of "$work/b16.json")"
check "b: exactly one of two conflicting batches commits (got $s15/$s16)" \
  bash -c "[[ '$s15 $s16' == '200 409' || '$s15 $s16' == '409 200' ]]"
winner=15; [ "$s16" = 200 ] && winner=16
loser=$((31 - winner))
check "b: loser reports id_conflict" test "$(code_of "$work/b$loser.json")" = id_conflict
check "b: stored quantity is the winner's ($winner), never overwritten" \
  test "$(sql "select quantity::int from libep_private.catches where id='$(id 411)'")" = "$winner"
check "b: loser created no extra rows" test "$(rows_for 4)" = 3

# ---------- c. revocation racing an in-flight batch ----------
# c1: revocation commits first while the batch waits on the device lock -> 403, nothing committed.
provision 5
{ echo "begin;"; echo "insert into libep_private.device_events(id,device_id,event_type,actor_auth_user_id) values('$(id 507)','$(id 505)','revoked','$(id 509)');"
  wait_blocked_sql c1_batch; echo "commit;"; } | psql_session c1_revoke >/dev/null &
p1=$!
wait_parked c1_revoke # revocation holds the device lock, uncommitted
rpc_sql "$(auth_user 5)" "$(batch 5)" | psql_session c1_batch >"$work/c1.json" &
p2=$!
wait $p1 $p2
check "c1: batch blocked behind a revocation is rejected device_revoked" test "$(code_of "$work/c1.json")" = device_revoked
check "c1: none of its 3 records committed" test "$(rows_for 5)" = 0

# c2: batch holds the device lock first; revocation waits -> batch commits all 3, then revoked.
provision 6
{ echo "begin;"; rpc_sql "$(auth_user 6)" "$(batch 6)"; wait_blocked_sql c2_revoke; echo "commit;"; } |
  psql_session c2_batch >"$work/c2.json" &
p1=$!
wait_parked c2_batch # batch has run and holds the device lock, uncommitted
psql_session c2_revoke >/dev/null <<SQL &
insert into libep_private.device_events(id,device_id,event_type,actor_auth_user_id) values('$(id 607)','$(id 605)','revoked','$(id 609)');
SQL
p2=$!
wait $p1 $p2
jq -c 'select(type == "object")' "$work/c2.json" >"$work/c2r.json" 2>/dev/null || true
check "c2: batch that took the lock first commits with 200" test "$(status_of "$work/c2r.json")" = 200
check "c2: all 3 records committed" test "$(rows_for 6)" = 3
rpc_sql "$(auth_user 6)" "$(batch 6)" | psql_session c2_after >"$work/c2b.json"
check "c2: the next replay after revocation is denied" test "$(code_of "$work/c2b.json")" = device_revoked
check "c2: denial removed nothing" test "$(rows_for 6)" = 3

# c3: true race, released together, repeated: every outcome is all-or-nothing.
partial=0 commits=0 denials=0
for round in 1 2 3 4 5; do
  slot=$((10 + round)) base=$(((10 + round) * 100))
  provision "$slot"
  start_barrier 2
  { barrier_wait_sql; rpc_sql "$(auth_user $slot)" "$(batch $slot)"; } | psql_session "c3b$round" >"$work/c3_$round.json" &
  p1=$!
  { barrier_wait_sql; echo "insert into libep_private.device_events(id,device_id,event_type,actor_auth_user_id) values('$(id $((base + 7)))','$(id $((base + 5)))','revoked','$(id $((base + 9)))');"; } |
    psql_session "c3r$round" >/dev/null &
  p2=$!
  wait $p1 $p2 "$barrier_pid"
  n="$(rows_for $slot)" s="$(status_of "$work/c3_$round.json")"
  if [ "$s" = 200 ] && [ "$n" = 3 ]; then commits=$((commits + 1));
  elif [ "$s" = 403 ] && [ "$n" = 0 ] && [ "$(code_of "$work/c3_$round.json")" = device_revoked ]; then denials=$((denials + 1));
  else partial=$((partial + 1)); fi
done
check "c3: 5 simultaneous revoke/batch races were all-or-nothing ($commits committed, $denials denied, $partial partial)" test "$partial" = 0

# ---------- d. lost acknowledgement, then resend ----------
# d1: the original commits but its reply is discarded; the resend gets the original IDs back.
provision 7
rpc_sql "$(auth_user 7)" "$(batch 7)" | psql_session d1_lost >/dev/null # acknowledgement lost
before="$(ledger_digest 7)"
rpc_sql "$(auth_user 7)" "$(batch 7)" | psql_session d1_resend >"$work/d1.json"
check "d1: resend after a lost ack returns 200" test "$(status_of "$work/d1.json")" = 200
check "d1: resend acknowledges the same IDs in submission order" \
  test "$(jq -c '[.body.results[].id]' "$work/d1.json")" = "$(batch 7 | jq -c '[.[].data.id]')"
check "d1: every resent record is already_present" \
  test "$(jq '[.body.results[] | select(.status == "already_present")] | length' "$work/d1.json")" = 3
check "d1: stored rows are byte-identical after resend" test "$(ledger_digest 7)" = "$before"
rpc_sql "$(auth_user 7)" "$(batch 7 99)" | psql_session d1_changed >"$work/d1c.json"
check "d1: a resend with changed content after a lost ack is a 409, not an overwrite" \
  test "$(code_of "$work/d1c.json")" = id_conflict
check "d1: stored rows still unchanged after the rejected resend" test "$(ledger_digest 7)" = "$before"

# d2: client times out while the original is still in flight; the resend waits, then sees it.
provision 8
{ echo "begin;"; rpc_sql "$(auth_user 8)" "$(batch 8)"; wait_blocked_sql d2_resend; echo "commit;"; } |
  psql_session d2_orig >/dev/null &
p1=$!
wait_parked d2_orig # original applied, not yet committed (ack not yet possible)
rpc_sql "$(auth_user 8)" "$(batch 8)" | psql_session d2_resend >"$work/d2.json" &
p2=$!
wait $p1 $p2
check "d2: resend racing the uncommitted original returns 200" test "$(status_of "$work/d2.json")" = 200
check "d2: resend reports all 3 as already_present, not a second insert" \
  test "$(jq '[.body.results[] | select(.status == "already_present")] | length' "$work/d2.json")" = 3
check "d2: exactly 3 rows persisted" test "$(rows_for 8)" = 3

echo "1..$planned"
if [ "$failed" -ne 0 ]; then echo "# FAILED $failed/$planned" >&2; exit 1; fi
echo "# PASS $planned/$planned"
