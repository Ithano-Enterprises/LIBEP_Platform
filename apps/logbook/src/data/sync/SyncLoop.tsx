import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';

import { useLogbook } from '../LogbookProvider';
import type { SyncOutcome } from './queue';
import type { Transport } from './transport';

/** Time between sends when nothing failed. [TO CONFIRM: sync interval] */
export const SYNC_INTERVAL_MS = 30_000;

export type SyncLoopHandle = {
  /** After a blocked send was fixed: send once now and restart the interval. */
  resume(): void;
};

/**
 * Sends waiting records in the background and refreshes the screens when
 * something was acknowledged. No transport, no sending. A blocked send
 * (400/401/403, or an error marked not retryable) pauses the loop with the
 * queue kept, until resume() is called.
 */
export function SyncLoop({
  transport,
  intervalMs = SYNC_INTERVAL_MS,
  onOutcome,
  ref,
}: {
  transport: Transport | null;
  intervalMs?: number;
  onOutcome?: (o: SyncOutcome) => void;
  ref?: Ref<SyncLoopHandle>;
}) {
  const { repo, refresh } = useLogbook();
  const resumeRef = useRef(() => {});

  useImperativeHandle(ref, () => ({ resume: () => resumeRef.current() }), []);

  useEffect(() => {
    if (!repo || !transport) return;
    const queue = repo.syncQueue(transport);
    let alive = true;
    let paused = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      let next = intervalMs;
      try {
        const o = await queue.runOnce();
        if (!alive) return;
        onOutcome?.(o);
        if (o.kind === 'sent' && o.acked > 0) refresh();
        if (o.kind === 'retry') next = o.afterMs;
        if (o.kind === 'blocked') paused = true;
      } catch {
        // Store busy or closed: try again next round.
      }
      if (alive && !paused) timer = setTimeout(tick, next);
    };
    resumeRef.current = () => {
      if (!alive || !paused) return;
      paused = false;
      void tick();
    };
    timer = setTimeout(tick, intervalMs);
    return () => {
      alive = false;
      clearTimeout(timer);
      resumeRef.current = () => {};
    };
  }, [repo, transport, intervalMs, refresh, onOutcome]);

  return null;
}
