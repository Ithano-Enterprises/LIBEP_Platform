import { createRef } from 'react';
import { act, render, waitFor } from '@testing-library/react-native';

import { LogbookProvider } from '../../LogbookProvider';
import { devSpecies } from '../../../dev/fixtures/reference';
import { seedDevReference } from '../../../dev/fixtures/seed';
import { openTestRepo } from '../../../test/sqlite';
import { createMockTransport, type MockStep } from '../mockTransport';
import { backoffMs } from '../queue';
import { SyncLoop, type SyncLoopHandle } from '../SyncLoop';

describe('SyncLoop', () => {
  it('a failed send leaves records waiting and schedules a retry', async () => {
    const ctx = await openTestRepo();
    await seedDevReference(ctx.db);
    const start = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: devSpecies[0].id, quantity: 1, gps: null });
    const mock = createMockTransport(['offline']);
    const outcomes: string[] = [];
    const open = () => Promise.resolve(ctx.repo);
    const { unmount } = render(
      <LogbookProvider open={open}>
        <SyncLoop transport={mock.transport} intervalMs={10} onOutcome={(o) => outcomes.push(o.kind)} />
      </LogbookProvider>,
    );
    await act(async () => {}); // open the store
    // The send fails (offline); the retry comes after the backoff (5 s), so
    // within the test the records stay waiting.
    await waitFor(async () => expect(await ctx.repo.getSyncState(c.id)).toBe('waiting'));
    expect(outcomes[0]).toBe('retry');
    unmount();
    expect(await ctx.repo.getSyncState(start.id)).toBe('waiting');
  });

  it('does nothing without a transport', async () => {
    const ctx = await openTestRepo();
    await seedDevReference(ctx.db);
    const s = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const open = () => Promise.resolve(ctx.repo);
    render(
      <LogbookProvider open={open}>
        <SyncLoop transport={null} intervalMs={5} />
      </LogbookProvider>,
    );
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(await ctx.repo.getSyncState(s.id)).toBe('on_device');
  });

  it('acks become sent', async () => {
    const ctx = await openTestRepo();
    await seedDevReference(ctx.db);
    const s = await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const mock = createMockTransport();
    const open = () => Promise.resolve(ctx.repo);
    render(
      <LogbookProvider open={open}>
        <SyncLoop transport={mock.transport} intervalMs={10} />
      </LogbookProvider>,
    );
    // Open the store (effects flush when act ends), then let the loop run
    // and refresh the screens inside act.
    await act(async () => {});
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(await ctx.repo.getSyncState(s.id)).toBe('sent');
  });
});

describe('blocked sends pause the loop (T19)', () => {
  const blocked = (status: number): MockStep => ({
    status,
    body: {
      contract_version: 1,
      error: { code: 'test_blocked', retryable: false, record_id: null, field: null },
    },
  });
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  async function loop(script: MockStep[]) {
    const ctx = await openTestRepo();
    await seedDevReference(ctx.db);
    await ctx.repo.startTrip({ crewDeparted: 4, departureAt: ctx.deps.clock.now() });
    const c = await ctx.repo.logCatch({ speciesId: devSpecies[0].id, quantity: 1, gps: null });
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
    await act(async () => {}); // open the store
    return { ...ctx, catchId: c.id, send, outcomes, handle, unmount: view.unmount };
  }

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  describe.each([400, 401, 403])('blocked status %i', (status) => {
    it('sends once, keeps the queue, and stays paused', async () => {
      const { repo, catchId, send, outcomes, unmount } = await loop(Array(20).fill(blocked(status)));
      await advance(10);
      await advance(60_000);
      expect(send).toHaveBeenCalledTimes(1); // was 8+ on 62e4fad
      expect(outcomes).toEqual(['blocked']);
      expect(await repo.getSyncState(catchId)).not.toBe('sent'); // queue kept
      unmount();
    });
  });

  it('a 503 marked not retryable (sync_not_enabled) pauses like 401', async () => {
    const step: MockStep = {
      status: 503,
      body: { contract_version: 1, error: { code: 'sync_not_enabled', retryable: false, record_id: null, field: null } },
    };
    const { send, outcomes, unmount } = await loop(Array(20).fill(step));
    await advance(10);
    await advance(60 * 60_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(outcomes).toEqual(['blocked']);
    unmount();
  });

  it('explicit resume after recovery sends again and succeeds', async () => {
    const { repo, catchId, send, outcomes, handle, unmount } = await loop([blocked(401)]); // then ok
    await advance(10);
    await advance(60_000);
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => handle.current!.resume());
    await advance(0);
    expect(send).toHaveBeenCalledTimes(2); // exactly one more send
    expect(outcomes).toEqual(['blocked', 'sent']);
    expect(await repo.getSyncState(catchId)).toBe('sent');
    await advance(10); // the normal interval schedule restarts
    expect(outcomes).toEqual(['blocked', 'sent', 'idle']);
    unmount();
  });

  it('transient failures still retry with backoff (unchanged)', async () => {
    const { send, outcomes, unmount } = await loop(['offline']);
    await advance(10);
    expect(outcomes).toEqual(['retry']);
    await advance(backoffMs(1) - 1);
    expect(send).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(outcomes).toEqual(['retry', 'sent']);
    unmount();
  });

  it('429 is a retry that honours Retry-After, not blocked', async () => {
    const { send, outcomes, unmount } = await loop([{ status: 429, retryAfterMs: 30_000 }]);
    await advance(10);
    expect(outcomes).toEqual(['retry']);
    await advance(29_999);
    expect(send).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(outcomes).toEqual(['retry', 'sent']);
    unmount();
  });

  it('unmount while paused leaves no timers', async () => {
    const { send, handle, unmount } = await loop(Array(20).fill(blocked(401)));
    await advance(10);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
    handle.current?.resume(); // a late resume does nothing
    await advance(60_000);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
