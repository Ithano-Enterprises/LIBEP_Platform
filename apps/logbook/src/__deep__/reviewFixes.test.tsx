import { act, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LogbookProvider } from '../data/LogbookProvider';
import type { Repository } from '../data/repository';
import { createMockTransport, type MockStep } from '../data/sync/mockTransport';
import { backoffMs } from '../data/sync/queue';
import { SyncLoop, type SyncLoopHandle } from '../data/sync/SyncLoop';
import { devLandingSite } from '../dev/fixtures/reference';
import { EntryDetailScreen } from '../screens/EntryDetailScreen';
import { formatPlantDifference, formatPlantWeight, formatQuantity } from '../ui/format';
import { PreferencesProvider } from '../ui/preferences';
import { seeded, sid } from './helpers';

// Regressions for Andrew's review of the logbook stack (T17 on #31, T18 on
// #37, T19 on #40). Each case failed on the reviewed heads unless marked as
// a guard.

const GPS = { latitude: -2.27, longitude: 40.93, gps_accuracy_m: 12 };

describe('T17: the shown sync state follows the effective correction', () => {
  const setState = (ctx: Awaited<ReturnType<typeof seeded>>, id: string, state: string) =>
    ctx.db.runAsync('UPDATE sync_state SET state = ? WHERE record_id = ?', [state, id]);

  /** An open trip with one 15 kg catch the server has acknowledged, corrected to 16 kg. */
  async function corrected() {
    const ctx = await seeded();
    const trip = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: sid('tewa'), quantity: 15, gps: GPS });
    await setState(ctx, c.id, 'sent');
    const fix = await ctx.repo.correctCatch({ catchId: c.id, previousCorrectionId: null, quantity: 16 });
    const entry = async () => (await ctx.repo.listTripEntries(trip.trip_id)).find((e) => e.id === c.id)!;
    return { ...ctx, trip, c, fix, entry };
  }

  it('original sent + new correction unsent shows the correction as not sent', async () => {
    const ctx = await corrected();
    const e = await ctx.entry();
    expect(e.quantity).toBe(16);
    expect(e.sync_state).not.toBe('sent');
    expect(e.sync_state).toBe(await ctx.repo.getSyncState(ctx.fix.id));
    expect((await ctx.repo.getEntry(ctx.c.id))!.sync_state).toBe('on_device');
  });

  it('acknowledging the correction then shows sent (guard)', async () => {
    const ctx = await corrected();
    await setState(ctx, ctx.fix.id, 'sent');
    expect(await ctx.entry()).toMatchObject({ quantity: 16, sync_state: 'sent' });
  });

  it('second unsent correction on an acknowledged first correction is not sent', async () => {
    const ctx = await corrected();
    await setState(ctx, ctx.fix.id, 'sent');
    const fix2 = await ctx.repo.correctCatch({ catchId: ctx.c.id, previousCorrectionId: ctx.fix.id, quantity: 17 });
    const e = await ctx.entry();
    expect(e.quantity).toBe(17);
    expect(e.sync_state).toBe(await ctx.repo.getSyncState(fix2.id));
    expect(e.sync_state).not.toBe('sent');
  });

  it('uncorrected catches keep their own state (guard)', async () => {
    const ctx = await seeded();
    const trip = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: sid('tewa'), quantity: 15, gps: null });
    for (const s of ['on_device', 'waiting', 'sent', 'being_checked']) {
      await setState(ctx, c.id, s);
      expect((await ctx.repo.listTripEntries(trip.trip_id))[0].sync_state).toBe(s);
    }
  });

  it('the review flag is read from the original catch unless a correction is unsent', async () => {
    const ctx = await corrected();
    await setState(ctx, ctx.c.id, 'being_checked');
    expect((await ctx.entry()).sync_state).toBe('on_device'); // unsent correction wins
    await setState(ctx, ctx.fix.id, 'sent');
    expect((await ctx.entry()).sync_state).toBe('being_checked');
  });

  it('my grounds shows the same effective state', async () => {
    const ctx = await corrected();
    const spot = async () => (await ctx.repo.listGroundsCatches()).find((g) => g.id === ctx.c.id)!;
    expect(await spot()).toMatchObject({ quantity: 16, sync_state: 'on_device' });
    await setState(ctx, ctx.fix.id, 'sent');
    expect((await spot()).sync_state).toBe('sent');
  });

  it('queue: original acked, correction pending → the correction is sent next, then the entry shows sent', async () => {
    const ctx = await seeded();
    const trip = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: sid('tewa'), quantity: 15, gps: null });
    const mock = createMockTransport();
    const queue = ctx.repo.syncQueue(mock.transport);
    const entry = async () => (await ctx.repo.listTripEntries(trip.trip_id))[0];
    await queue.runOnce();
    expect((await entry()).sync_state).toBe('sent');
    const fix = await ctx.repo.correctCatch({ catchId: c.id, previousCorrectionId: null, quantity: 16 });
    expect((await entry()).sync_state).toBe('on_device');
    expect(await queue.runOnce()).toEqual({ kind: 'sent', acked: 1, unacked: 0 });
    expect(mock.batches[1].records.map((r) => r.data.id)).toEqual([fix.id]);
    expect(await entry()).toMatchObject({ quantity: 16, sync_state: 'sent' });
  });
});

describe('T18: plant weights keep their decimals', () => {
  it('formatters: plant weights and differences keep decimals, captain estimates stay whole kg', () => {
    expect(formatPlantWeight(15.4, 'kg')).toBe('15.4');
    expect(formatPlantWeight(15.4, 't')).toBe('0.0154');
    expect(formatPlantWeight(2400, 't')).toBe('2.4');
    expect(formatPlantDifference(0.4, 'kg')).toBe('+0.4');
    expect(formatPlantDifference(-0.4, 'kg')).toBe('−0.4');
    expect(formatPlantDifference(0.4, 't')).toBe('+0.0004');
    expect(formatPlantDifference(-0.4, 't')).toBe('−0.0004');
    expect(formatPlantDifference(0, 'kg')).toBe('±0');
    expect(formatPlantDifference(15.4 - 15, 'kg')).toBe('+0.4');
    expect(formatQuantity(15, 'kg')).toBe('15');
    expect(formatQuantity(2400, 't')).toBe('2.4');
  });

  async function weighedEntry(unit: 't' | 'kg') {
    const ctx = await seeded();
    const trip = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: sid('tewa'), quantity: 15, gps: GPS });
    await ctx.repo.applyPlantWeighing({
      id: 'w-deep-t18',
      trip_id: trip.trip_id,
      species_id: sid('tewa'),
      catch_id: c.id,
      weight: 15.4,
      unit: 'kg',
      weighed_at: ctx.deps.clock.now().toISOString(),
    });
    await ctx.repo.closeTrip({
      tripId: trip.trip_id,
      arrivalAt: ctx.deps.clock.now(),
      crewReturned: 4,
      landingSiteId: devLandingSite.id,
      distanceKm: null,
    });
    renderEntry(ctx.repo, c.id, unit);
    await screen.findByTestId('detail-species');
  }

  function renderEntry(repo: Repository, catchId: string, unit: 't' | 'kg') {
    const open = () => Promise.resolve(repo);
    render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 740 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
      >
        <LogbookProvider open={open}>
          <PreferencesProvider initialLang="en" initialUnit={unit}>
            <EntryDetailScreen catchId={catchId} onDone={jest.fn()} />
          </PreferencesProvider>
        </LogbookProvider>
      </SafeAreaProvider>,
    );
  }

  it('entry detail: captain 15 kg, plant 15.4 kg shows 15.4 and +0.4, never 15 or ±0', async () => {
    await weighedEntry('kg');
    expect(screen.getByTestId('detail-actual')).toHaveTextContent(/^15\.4$/);
    expect(screen.getByTestId('detail-diff')).toHaveTextContent(/^\+0\.4$/);
  });

  it('entry detail in t: 0.0154 and +0.0004', async () => {
    await weighedEntry('t');
    expect(screen.getByTestId('detail-actual')).toHaveTextContent(/^0\.0154$/);
    expect(screen.getByTestId('detail-diff')).toHaveTextContent(/^\+0\.0004$/);
  });
});

describe('T19: background sync stops after a blocking response', () => {
  const blocked = (status: number): MockStep => ({
    status,
    body: { contract_version: 1, error: { code: 'test_blocked', retryable: false, record_id: null, field: null } },
  });
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  async function loop(script: MockStep[]) {
    const ctx = await seeded();
    await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: sid('tewa'), quantity: 15, gps: null });
    const mock = createMockTransport(script);
    const send = jest.spyOn(mock.transport, 'send');
    const outcomes: string[] = [];
    const handle = createRef<SyncLoopHandle>();
    const open = () => Promise.resolve(ctx.repo);
    const view = render(
      <LogbookProvider open={open}>
        <SyncLoop ref={handle} transport={mock.transport} intervalMs={10} onOutcome={(o) => outcomes.push(o.kind)} />
      </LogbookProvider>,
    );
    await act(async () => {});
    return { ...ctx, catchId: c.id, send, outcomes, handle, unmount: view.unmount };
  }

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  describe.each([400, 401, 403])('blocked status %i', (status) => {
    it('sends once, keeps the queue, and stays paused', async () => {
      const ctx = await loop(Array(20).fill(blocked(status)));
      await advance(10);
      await advance(60_000);
      expect(ctx.send).toHaveBeenCalledTimes(1);
      expect(ctx.outcomes).toEqual(['blocked']);
      expect(await ctx.repo.getSyncState(ctx.catchId)).not.toBe('sent');
      ctx.unmount();
    });
  });

  it('503 marked not retryable (sync_not_enabled) pauses too', async () => {
    const step: MockStep = {
      status: 503,
      body: { contract_version: 1, error: { code: 'sync_not_enabled', retryable: false, record_id: null, field: null } },
    };
    const ctx = await loop(Array(20).fill(step));
    await advance(10);
    await advance(60 * 60_000);
    expect(ctx.send).toHaveBeenCalledTimes(1);
    ctx.unmount();
  });

  it('explicit resume after recovery sends again and succeeds', async () => {
    const ctx = await loop([blocked(401)]);
    await advance(10);
    await advance(60_000);
    await act(async () => ctx.handle.current!.resume());
    await advance(0);
    expect(ctx.send).toHaveBeenCalledTimes(2);
    expect(ctx.outcomes).toEqual(['blocked', 'sent']);
    expect(await ctx.repo.getSyncState(ctx.catchId)).toBe('sent');
    await advance(10);
    expect(ctx.outcomes).toEqual(['blocked', 'sent', 'idle']);
    ctx.unmount();
  });

  it('transient failures and 429 still retry on their delay (guard)', async () => {
    const ctx = await loop(['offline', { status: 429, retryAfterMs: 30_000 }]);
    await advance(10);
    await advance(backoffMs(1));
    expect(ctx.outcomes).toEqual(['retry', 'retry']);
    await advance(29_999);
    expect(ctx.send).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(ctx.outcomes).toEqual(['retry', 'retry', 'sent']);
    ctx.unmount();
  });

  it('unmount while paused leaves no timers (guard)', async () => {
    const ctx = await loop(Array(20).fill(blocked(401)));
    await advance(10);
    ctx.unmount();
    expect(jest.getTimerCount()).toBe(0);
  });
});
