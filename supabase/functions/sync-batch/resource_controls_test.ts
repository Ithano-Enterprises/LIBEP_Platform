import fixture from "../../../contract/fixtures/mobile-v0.2-batch.json" with { type: "json" };
import { createSyncHandler, type SyncDependencies } from "./handler.ts";
import { createBackend } from "./backend.ts";
import { handlerFromEnvironment } from "./index.ts";
import { createFixedWindowLimiter } from "./rate_limit.ts";

// T13: request deadline, cancellation and the optional rate-limit mechanism.
// Durations here are test configuration, not proposed production values (PENDING T04).
const user = "00000000-0000-4000-8000-000000000101";
const DEADLINE = 50;
function assert(v: unknown, message = "Assertion failed"): asserts v {
  if (!v) throw new Error(message);
}
const ok = (records: unknown[]) => ({
  status: 200,
  body: {
    contract_version: 1,
    results: records.map((r) => ({
      id: (r as { data: { id: string } }).data.id,
      status: "inserted",
    })),
  },
});
function setup(overrides: Partial<SyncDependencies> = {}) {
  const calls: string[] = [];
  const deps: SyncDependencies = {
    enabled: true,
    maxBytes: 10000,
    limits: { maxRecords: 50, maxCrew: 24 },
    requestDeadlineMs: DEADLINE,
    verifyUser: () => {
      calls.push("verify");
      return Promise.resolve(user);
    },
    commit: (_uid, records) => {
      calls.push("commit");
      return Promise.resolve(ok(records));
    },
    ...overrides,
  };
  return { handler: createSyncHandler(deps), calls };
}
const headers = { authorization: "Bearer user-token", "content-type": "application/json" };
const request = (init: RequestInit = {}) =>
  new Request("https://test.invalid/sync-batch", {
    method: "POST",
    headers,
    body: JSON.stringify(fixture),
    ...init,
  });
/** A body that sends some bytes and then stalls forever (never closes). */
function stalledBody(prefix = '{"contract_version":1,"records":[') {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(prefix));
    },
    cancel() {
      cancelled = true;
    },
  });
  return { body, wasCancelled: () => cancelled };
}
const never = <T>() => new Promise<T>(() => {});
async function timed(p: Promise<Response>) {
  const start = performance.now();
  const response = await p;
  return { response, elapsed: performance.now() - start, reply: await response.json() };
}

Deno.test("stalled request body is terminated at the deadline and never commits", async () => {
  const { body, wasCancelled } = stalledBody();
  const { handler, calls } = setup();
  const { response, elapsed, reply } = await timed(handler(request({ body })));
  assert(response.status === 503, `status ${response.status}`);
  assert(reply.error.code === "request_deadline_exceeded" && reply.error.retryable === true);
  assert(!("results" in reply));
  assert(calls.join() === "verify", calls.join());
  assert(wasCancelled(), "stalled body stream was not cancelled");
  assert(elapsed < DEADLINE * 20, `took ${elapsed}ms`);
});

Deno.test("a body that is complete JSON but never closes still cannot commit", async () => {
  const { body } = stalledBody(JSON.stringify(fixture));
  const { handler, calls } = setup();
  const { response } = await timed(handler(request({ body })));
  assert(response.status === 503 && !calls.includes("commit"));
});

Deno.test("stalled credential upstream is terminated at the deadline and never commits", async () => {
  let seen: AbortSignal | undefined;
  const { handler, calls } = setup({
    verifyUser: (_t, signal) => {
      seen = signal;
      return never();
    },
  });
  const { response, reply } = await timed(handler(request()));
  assert(response.status === 503 && reply.error.code === "request_deadline_exceeded");
  assert(reply.error.retryable === true && calls.length === 0);
  assert(seen?.aborted, "upstream call was not cancelled");
});

Deno.test("stalled commit upstream is cancelled and reported as unknown, retryable outcome", async () => {
  let seen: AbortSignal | undefined;
  const { handler } = setup({
    commit: (_u, _r, signal) => {
      seen = signal;
      return never();
    },
  });
  const { response, elapsed, reply } = await timed(handler(request()));
  // The commit may have reached the database, so this is NOT "nothing written".
  assert(response.status === 503 && reply.error.code === "sync_unavailable");
  assert(reply.error.retryable === true && !("results" in reply));
  assert(seen?.aborted, "commit upstream was not cancelled");
  assert(elapsed < DEADLINE * 20, `took ${elapsed}ms`);
});

Deno.test("client disconnect cancels the request before any commit", async () => {
  const client = new AbortController();
  const { body, wasCancelled } = stalledBody();
  const { handler, calls } = setup({ requestDeadlineMs: 60_000 });
  const pending = handler(request({ body, signal: client.signal }));
  await new Promise((r) => setTimeout(r, 5));
  client.abort();
  const response = await pending;
  assert(response.status === 503 && !calls.includes("commit"));
  assert(wasCancelled());
});

Deno.test("adapter passes the request deadline to real fetch calls", async () => {
  const signals: AbortSignal[] = [];
  const fake: typeof fetch = (_input, init) => {
    signals.push(init!.signal!);
    return new Promise((_, reject) =>
      init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason))
    );
  };
  // Upstream timeout is longer than the request deadline: the deadline must win.
  const backend = createBackend("https://project.test", "server-secret", 60_000, fake);
  const { handler } = setup({ verifyUser: backend.verifyUser, commit: backend.commit });
  const { response, elapsed } = await timed(handler(request()));
  assert(response.status === 503 && signals.length === 1 && signals[0].aborted);
  assert(elapsed < DEADLINE * 20, `took ${elapsed}ms`);
});

Deno.test("oversize streamed body without Content-Length is rejected and never commits", async () => {
  const big = new TextEncoder().encode(JSON.stringify(fixture));
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < 4; i++) controller.enqueue(big);
      controller.close();
    },
  });
  const { handler, calls } = setup({ maxBytes: big.byteLength * 2 });
  const response = await handler(request({ body }));
  assert(response.status === 413 && (await response.json()).error.code === "body_too_large");
  assert(!calls.includes("commit"));
});

Deno.test("oversize declared Content-Length is rejected before reading or committing", async () => {
  const { handler, calls } = setup({ maxBytes: 100 });
  const response = await handler(
    request({ headers: { ...headers, "content-length": "999999999999999999999" } }),
  );
  assert(response.status === 413 && !calls.includes("commit"));
});

Deno.test("rate limit, when enabled in test config, returns 429 with Retry-After and no commit", async () => {
  let now = 1_000_000;
  const { handler, calls } = setup({ rateLimit: createFixedWindowLimiter(2, 60_000, () => now) });
  assert((await handler(request())).status === 200);
  assert((await handler(request())).status === 200);
  const limited = await handler(request());
  const reply = await limited.json();
  assert(limited.status === 429, `status ${limited.status}`);
  assert(reply.error.code === "rate_limited" && reply.error.retryable === true);
  assert(limited.headers.get("retry-after") === "60" && !("results" in reply));
  assert(calls.filter((c) => c === "commit").length === 2);
  now += 60_000;
  assert((await handler(request())).status === 200, "window did not reset");
});

Deno.test("rate limit is per verified device, not per request body", async () => {
  let id = user;
  const limiter = createFixedWindowLimiter(1, 60_000, () => 0);
  const { handler } = setup({ rateLimit: limiter, verifyUser: () => Promise.resolve(id) });
  assert((await handler(request())).status === 200);
  assert((await handler(request())).status === 429);
  id = "00000000-0000-4000-8000-000000000102";
  assert((await handler(request())).status === 200);
});

Deno.test("rate limiter rejects invalid configuration and bounds tracked keys", () => {
  for (const [n, w] of [[0, 1], [1, 0], [1.5, 1], [1, Infinity]]) {
    let threw = false;
    try {
      createFixedWindowLimiter(n, w);
    } catch {
      threw = true;
    }
    assert(threw, `accepted ${n}/${w}`);
  }
  const limiter = createFixedWindowLimiter(5, 1000, () => 0, 2);
  assert(limiter("a").allowed && limiter("b").allowed && !limiter("c").allowed);
});

Deno.test("rate limiting is off by default and fails closed when half-configured", async () => {
  const base: Record<string, string> = {
    LIBEP_SYNC_ENABLED: "true",
    SUPABASE_URL: "https://project.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-only",
    LIBEP_SYNC_MAX_BYTES: "10000",
    LIBEP_SYNC_MAX_RECORDS: "50",
    LIBEP_SYNC_MAX_CREW: "24",
    LIBEP_SYNC_TIMEOUT_MS: "1000",
    LIBEP_SYNC_REQUEST_DEADLINE_MS: "1000",
  };
  const disabled = async (env: Record<string, string>) => {
    const h = handlerFromEnvironment((name) => env[name]);
    // GET avoids any upstream call: a configured handler answers 405, a disabled one 503.
    const r = await h(new Request("https://test.invalid/sync-batch"));
    return r.status === 503 && (await r.json()).error.code === "sync_not_enabled";
  };
  assert(!(await disabled(base)), "complete configuration should enable the handler");
  const { LIBEP_SYNC_REQUEST_DEADLINE_MS: _, ...noDeadline } = base;
  assert(await disabled(noDeadline), "missing deadline must fail closed");
  assert(await disabled({ ...base, LIBEP_SYNC_RATE_LIMIT: "on" }), "on without numbers");
  assert(
    await disabled({ ...base, LIBEP_SYNC_RATE_LIMIT: "yes" }),
    "unknown mode must fail closed",
  );
  assert(
    !(await disabled({
      ...base,
      LIBEP_SYNC_RATE_LIMIT: "on",
      LIBEP_SYNC_RATE_LIMIT_MAX_REQUESTS: "3",
      LIBEP_SYNC_RATE_LIMIT_WINDOW_MS: "1000",
    })),
    "explicit test configuration enables the limiter",
  );
});
