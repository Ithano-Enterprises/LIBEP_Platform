# Mobile defect review checklist (T17, T18, T19)

Prepared 2026-12-11 by Andrew's backend review, read-only. Nothing was committed to
Benjamin's branches. Each section lists the exact regression tests Andrew expects to see
before re-approving. Test names and APIs follow the code on the reviewed heads; adapt
names if the fix renames things, but keep every assertion.

| Task | PR | Reviewed head (unchanged on 2026-12-11) | Change request |
|---|---|---|---|
| T17 | #31 `feat/logbook-data-layer` | `bf9f726` | 2026-11-04, `repository.ts:367` |
| T18 | #37 `feat/logbook-entry-detail` | `95b8472` | 2026-11-04, `format.ts:10` |
| T19 | #40 `feat/logbook-sync-queue` | `62e4fad` | 2026-11-05, `SyncLoop.tsx:41` |

Where it applies, the regression goes in #43 (`test/logbook-deep-tests`) as well as the
PR that owns the code. Dependent branches must be rebased so the fix is inherited.
Every new test must fail on the reviewed head and pass on the fix. Say so in the PR.

## T17: unsent correction must not show as sent (#31)

Root cause: `listTripEntries` joins `sync_state` on `e.id` (the original catch), so a
catch whose effective value comes from an unsent correction shows the original's state.

File: `apps/logbook/src/data/__tests__/repository.test.ts` (and the #43 deep suite).

```ts
describe('effective sync state follows the effective correction (T17)', () => {
  it('original sent + new correction unsent shows the correction as not sent', async () => {
    const { db, repo } = await seeded();
    const trip = (await repo.getOpenTrip())!;
    const c = await repo.logCatch({ speciesId: speciesId('tewa'), quantity: 15, gps: null });
    // Simulate the server acknowledging the original catch.
    await db.runAsync("UPDATE sync_state SET state = 'sent' WHERE record_id = ?", [c.id]);
    const fix = await repo.correctCatch({ catchId: c.id, previousCorrectionId: null, quantity: 16 });

    const [entry] = (await repo.listTripEntries(trip.trip_id)).filter((e) => e.id === c.id);
    expect(entry.quantity).toBe(16);               // effective value
    expect(entry.sync_state).not.toBe('sent');      // was 'sent' on bf9f726
    expect(entry.sync_state).toBe(await repo.getSyncState(fix.id)); // follows the correction
  });

  it('acknowledging the correction then shows sent', async () => {
    // Same setup; then mark the correction (fix.id) sent.
    // expect(entry.sync_state).toBe('sent') and quantity 16.
  });

  it('second unsent correction on an acknowledged first correction is not sent', async () => {
    // original sent, correction 1 sent, correction 2 (previousCorrectionId = c1.id) unsent
    // -> entry shows correction 2's state, quantity from correction 2.
  });

  it('uncorrected catches keep their own state', async () => {
    // A catch with no corrections still reports its own sync_state (regression guard).
  });
});
```

Also check: the review or hold state (`being_checked`, and in #40 `review`/`cleared`)
keeps its intended meaning. If review state belongs to the original catch, the test
must say which record it is read from. If the #40 queue acknowledges the correction
through `applyFeed` or `send`, add the same "original acked, correction pending" case
at queue level in `sync/__tests__/sync.test.ts` with `createMockTransport`.

## T18: plant weights keep their decimals (#37)

Root cause: plant weights use the whole-kg captain formatter, and `formatSigned` rounds
before choosing the sign, so a 0.4 kg discrepancy shows as `±0`.

File: `apps/logbook/src/ui/__tests__/format.test.ts`, plus an `EntryDetailScreen` test.

```ts
describe('plant weight precision (T18)', () => {
  it('keeps a fractional plant weight in kg and in t', () => {
    expect(formatPlantWeight(15.4, 'kg')).toBe('15.4');   // was '15'
    expect(formatPlantWeight(15.4, 't')).toBe('0.0154');  // no rounding to 0.015
    expect(formatPlantWeight(2400, 't')).toBe('2.4');     // no trailing zeros
  });

  it('shows sub-kg differences with the right sign', () => {
    expect(formatPlantDifference(0.4, 'kg')).toBe('+0.4');   // was '±0'
    expect(formatPlantDifference(-0.4, 'kg')).toBe('−0.4');  // U+2212, as today
    expect(formatPlantDifference(0.4, 't')).toBe('+0.0004');
    expect(formatPlantDifference(-0.4, 't')).toBe('−0.0004');
    expect(formatPlantDifference(0, 'kg')).toBe('±0');       // only exactly zero
  });

  it('captain estimates stay whole kg on purpose', () => {
    expect(formatQuantity(15, 'kg')).toBe('15');
    expect(formatQuantity(2400, 't')).toBe('2.4');
  });
});
```

Screen-level test: an entry with captain estimate 15 kg and plant weight 15.4 kg must
render `15.4` and `+0.4` (kg), never `15` or `±0`. Repeat in t.

`formatPlantWeight` and `formatPlantDifference` are suggested names. An explicit
precision argument is also acceptable, as long as captain and plant paths cannot be
confused. [TO CONFIRM: how many decimals the plant scale reports; this is a T03 plant
rule. Until then the display must not drop any precision the stored value has.]
Floating-point safety: 15.4 − 15 must show `+0.4`, not `+0.40000000000000036`.

## T19: stop auto-sending after 400/401/403 (#40)

Root cause: `SyncLoop` schedules the next `tick` after every outcome, including
`blocked`. With an always-401 transport and `intervalMs = 10`, the focused test saw 8
sends instead of 1.

File: `apps/logbook/src/data/sync/__tests__/SyncLoop.test.tsx` (and the #43 deep suite).
Use Jest fake timers. Count sends by wrapping `mock.transport.send` in `jest.fn`.

```tsx
describe.each([400, 401, 403])('blocked status %i pauses the loop (T19)', (status) => {
  it('sends once, keeps the queue, and stays paused', async () => {
    jest.useFakeTimers();
    // seed reference, startTrip, logCatch as in the existing tests
    const mock = createMockTransport(Array(20).fill({ status, body: { contract_version: 1,
      error: { code: 'test_blocked', retryable: false, record_id: null, field: null } } }));
    const send = jest.spyOn(mock.transport, 'send');
    // render <SyncLoop transport={mock.transport} intervalMs={10} onOutcome={push} />
    await act(async () => { jest.advanceTimersByTime(10); });
    await act(async () => { jest.advanceTimersByTime(60_000); });
    expect(send).toHaveBeenCalledTimes(1);                // was 8+ on 62e4fad
    expect(outcomes).toEqual(['blocked']);
    expect(await repo.getSyncState(catchId)).not.toBe('sent'); // queue kept
  });
});

it('explicit resume after recovery sends again and succeeds', async () => {
  // Blocked with 401 as above; then switch to a succeeding transport (or script a 200)
  // and call the explicit resume API (prop, context action or returned handle).
  // expect exactly one more send, outcome 'sent', records acknowledged,
  // and the normal interval schedule restarts.
});

it('transient failures still retry with backoff (unchanged)', async () => {
  // 'offline' then success: after advancing past the backoff (5 s today) there is a
  // second send. 429 with retryAfterMs is still a retry that honours that delay, not 'blocked'.
});

it('unmount while paused leaves no timers', async () => {
  // jest.getTimerCount() === 0 after unmount.
});
```

## Related observations (not new change requests)

- The #40 queue retries every `status >= 500`, so 503 `sync_not_enabled`
  (`retryable: false`) is retried with backoff. Under the contract that should wait
  for configuration recovery. Benjamin can treat `retryable: false` like `blocked`,
  or keep the backoff deliberately and document it.
- The #40 queue already maps 429 to a retry that uses `retryAfterMs`, which matches
  the backend's 429 `rate_limited` with Retry-After (off by default, PENDING T04).
