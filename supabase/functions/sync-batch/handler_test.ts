import fixture from "../../../contract/fixtures/mobile-v0.2-batch.json" with { type: "json" };
import { createSyncHandler, type SyncDependencies } from "./handler.ts";
import { createBackend } from "./backend.ts";
import { handlerFromEnvironment } from "./index.ts";
const user = "00000000-0000-4000-8000-000000000101";
function assert(v: unknown): asserts v {
  if (!v) throw new Error("Assertion failed");
}
function request(body: unknown = fixture, headers: Record<string, string> = {}) {
  return new Request("https://test.invalid/sync-batch", {
    method: "POST",
    headers: { authorization: "Bearer user-token", "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}
function setup(overrides: Partial<SyncDependencies> = {}) {
  const calls: string[] = [];
  const deps: SyncDependencies = {
    enabled: true,
    maxBytes: 10000,
    limits: { maxRecords: 50, maxCrew: 24 },
    requestDeadlineMs: 5000,
    verifyUser: (_token) => {
      calls.push("verify");
      return Promise.resolve(user);
    },
    commit: (uid, records) => {
      assert(uid === user);
      calls.push("commit");
      return Promise.resolve({
        status: 200,
        body: {
          contract_version: 1,
          results: records.map((r) => ({
            id: (r as { data: { id: string } }).data.id,
            status: "inserted",
          })),
        },
      });
    },
    ...overrides,
  };
  return { handler: createSyncHandler(deps), calls };
}
Deno.test("handler verifies identity before validating and committing one batch", async () => {
  const { handler, calls } = setup();
  const r = await handler(request());
  assert(r.status === 200);
  assert(calls.join() === "verify,commit");
  assert((await r.json()).results.length === 4);
  assert(r.headers.get("cache-control") === "no-store");
});
Deno.test("disabled endpoint never reads credentials or invokes persistence", async () => {
  const { handler, calls } = setup({ enabled: false });
  assert((await handler(request())).status === 503);
  assert(calls.length === 0);
});
Deno.test("method and browser origins are denied before verification", async () => {
  for (
    const req of [
      new Request("https://test.invalid/"),
      request(fixture, { origin: "https://example.test" }),
    ]
  ) {
    const { handler, calls } = setup();
    assert([403, 405].includes((await handler(req)).status));
    assert(calls.length === 0);
  }
});
Deno.test("missing or expired credential never commits or validates body", async () => {
  const { handler, calls } = setup({ verifyUser: () => Promise.resolve(null) });
  assert((await handler(request())).status === 401);
  assert(calls.length === 0);
  const result = await setup().handler(request(fixture, { authorization: "Basic secret" }));
  assert(result.status === 401);
});
Deno.test("invalid field stops before database and identifies the offending record", async () => {
  const bad = structuredClone(fixture);
  bad.records[1].data.quantity = "0";
  const { handler, calls } = setup();
  const r = await handler(request(bad));
  const b = await r.json();
  assert(
    r.status === 422 && b.error.record_id === fixture.records[1].data.id &&
      b.error.field === "quantity",
  );
  assert(calls.join() === "verify");
});
Deno.test("byte limit is enforced before commit", async () => {
  const { handler, calls } = setup({ maxBytes: 10 });
  assert((await handler(request())).status === 413);
  assert(calls.join() === "verify");
});
Deno.test("malformed JSON media type becomes documented 400", async () => {
  const { handler, calls } = setup();
  assert((await handler(request(fixture, { "content-type": "text/plain" }))).status === 400);
  assert(calls.join() === "verify");
});
Deno.test("database conflict and revocation are preserved without acknowledgements", async () => {
  for (const status of [403, 409, 422]) {
    const body = {
      contract_version: 1,
      error: {
        code: "test_failure",
        retryable: false,
        record_id: fixture.records[1].data.id,
        field: null,
      },
    };
    const { handler } = setup({ commit: () => Promise.resolve({ status, body }) });
    const r = await handler(request());
    assert(r.status === status);
    assert(!(await r.json()).results);
  }
});
Deno.test("no success response before the database promise resolves", async () => {
  let finish!: (x: { status: number; body: unknown }) => void;
  const { handler } = setup({
    commit: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  let completed = false;
  const response = handler(request()).then((r) => {
    completed = true;
    return r;
  });
  // Yield one turn so the body can be consumed and commit entered.
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert(!completed);
  finish({
    status: 200,
    body: {
      contract_version: 1,
      results: fixture.records.map(({ data }) => ({ id: data.id, status: "inserted" })),
    },
  });
  assert((await response).status === 200);
});
Deno.test("unknown commit outcome returns retryable error without leaking internals", async () => {
  const { handler } = setup({
    commit: () => Promise.reject(new Error("secret-token SQL customer GPS")),
  });
  const r = await handler(request());
  const raw = await r.text();
  assert(r.status === 503);
  assert(!raw.includes("secret-token"));
  assert(JSON.parse(raw).error.retryable);
});
Deno.test("verified Auth endpoint supplies identity; body metadata cannot impersonate it", async () => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fake: typeof fetch = (input, init) => {
    calls.push({ url: String(input), init });
    return Promise.resolve(Response.json(
      calls.length === 1
        ? { id: user, user_metadata: { captain_id: "forged" } }
        : { status: 200, body: { contract_version: 1, results: [] } },
    ));
  };
  const backend = createBackend("https://project.test", "server-secret", 1000, fake);
  assert(await backend.verifyUser("user-token") === user);
  await backend.commit(user, []);
  assert(calls[0].url === "https://project.test/auth/v1/user");
  assert(new Headers(calls[0].init?.headers).get("authorization") === "Bearer user-token");
  assert(JSON.parse(String(calls[1].init?.body)).p_auth_user_id === user);
  assert(new Headers(calls[1].init?.headers).get("authorization") === "Bearer server-secret");
  assert(calls.every((c) => c.init?.redirect === "error" && c.init.signal instanceof AbortSignal));
});
Deno.test("Auth rejection differs from Auth outage", async () => {
  for (const status of [401, 403]) {
    const b = createBackend(
      "https://project.test",
      "key",
      1000,
      () => Promise.resolve(new Response(null, { status })),
    );
    assert(await b.verifyUser("token") === null);
  }
  const b = createBackend(
    "https://project.test",
    "key",
    1000,
    () => Promise.resolve(new Response(null, { status: 500 })),
  );
  let rejected = false;
  try {
    await b.verifyUser("token");
  } catch {
    rejected = true;
  }
  assert(rejected);
});
Deno.test("configuration fails closed without guessing limits", async () => {
  for (const config of [{}, { LIBEP_SYNC_ENABLED: "true" }, { LIBEP_SYNC_ENABLED: "false" }]) {
    const h = handlerFromEnvironment((name) => (config as Record<string, string>)[name]);
    assert((await h(request())).status === 503);
  }
});

Deno.test("malformed or incomplete RPC success cannot acknowledge an atomic batch", async () => {
  const results = fixture.records.map(({ data }) => ({ id: data.id, status: "inserted" }));
  const invalid = [
    null,
    {},
    { contract_version: 2, results },
    { contract_version: 1, results: [] },
    { contract_version: 1, results: results.slice(1) },
    { contract_version: 1, results: [...results, results[0]] },
    { contract_version: 1, results: results.map(() => results[0]) },
    { contract_version: 1, results: results.map((r) => ({ ...r, status: "queued" })) },
    { contract_version: 1, results: results.map((r) => ({ ...r, status: ["inserted"] })) },
    { contract_version: 1, results: results.map((r) => ({ ...r, internal: "secret" })) },
    { contract_version: 1, results: results.map((r) => ({ ...r, id: user })) },
    { contract_version: 1, results, error: { code: "secret_database_exception" } },
  ];
  for (const body of invalid) {
    const { handler } = setup({ commit: () => Promise.resolve({ status: 200, body }) });
    const response = await handler(request());
    const reply = await response.json();
    assert(response.status === 503 && reply.error.code === "sync_unavailable");
    assert(reply.error.retryable === true && !("results" in reply));
    assert(!JSON.stringify(reply).includes("secret_database_exception"));
  }
});

Deno.test("atomic acknowledgements allow canonical UUID case, reordered results and repeated IDs", async () => {
  const batch = structuredClone(fixture);
  batch.records[0].data.id = "abcdefab-0000-4000-8000-000000000001".toUpperCase();
  batch.records[0].data.trip_id = batch.records[0].data.id;
  // This boundary test uses injected persistence; foreign-key behavior is tested in SQL.
  batch.records.push(structuredClone(batch.records[0]));
  const results = batch.records.map(({ data }, i) => ({
    id: data.id.toLowerCase(),
    status: i === batch.records.length - 1 ? "already_present" : "inserted",
  })).reverse();
  const { handler } = setup({
    commit: () => Promise.resolve({ status: 200, body: { contract_version: 1, results } }),
  });
  assert((await handler(request(batch))).status === 200);
});

Deno.test("malformed RPC failures become safe retryable errors without leaking payloads", async () => {
  const error = { code: "scope_denied", retryable: false, record_id: null, field: null };
  for (
    const body of [
      { contract_version: 1, error: { ...error, retryable: true } },
      { contract_version: 1, error: { ...error, record_id: user } },
      { contract_version: 1, error: { ...error, code: "SQL secret" } },
      { contract_version: 1, error, results: [] },
      { contract_version: 1, error: null },
    ]
  ) {
    const { handler } = setup({ commit: () => Promise.resolve({ status: 403, body }) });
    const response = await handler(request());
    assert(response.status === 503);
    assert((await response.json()).error.code === "sync_unavailable");
  }
});

Deno.test("adapter-level malformed RPC envelopes return safe retryable 503 without acknowledgements", async () => {
  // T16: exercise backend.ts and handler.ts together with fake PostgREST replies.
  const results = fixture.records.map(({ data }) => ({ id: data.id, status: "inserted" }));
  const replies: Response[] = [
    new Response("not json", { status: 200 }),
    Response.json(null),
    Response.json([]),
    Response.json({ status: "200", body: { contract_version: 1, results } }),
    Response.json({ status: 200 }),
    Response.json({ status: 201, body: { contract_version: 1, results } }),
    Response.json({ status: 500, body: { contract_version: 1, error: { code: "internal" } } }),
    Response.json({ status: 200, body: { contract_version: 1, results: results.slice(1) } }),
    Response.json({ message: "secret_database_exception" }, { status: 500 }),
  ];
  for (const reply of replies) {
    let call = 0;
    const fake: typeof fetch = () =>
      Promise.resolve(++call === 1 ? Response.json({ id: user }) : reply.clone());
    const backend = createBackend("https://project.test", "server-secret", 1000, fake);
    const { handler } = setup({ verifyUser: backend.verifyUser, commit: backend.commit });
    const response = await handler(request());
    const raw = await response.text();
    const body = JSON.parse(raw);
    assert(response.status === 503 && body.error.code === "sync_unavailable");
    assert(body.error.retryable === true && body.error.record_id === null);
    assert(!("results" in body) && !raw.includes("secret"));
    assert(call === 2);
  }
});

Deno.test("repeated input IDs with wrong acknowledgement multiplicity are not acknowledged", async () => {
  const batch = structuredClone(fixture);
  batch.records.push(structuredClone(batch.records[0]));
  const ids = batch.records.map(({ data }) => data.id);
  const wrong = [
    ids.slice(0, -1), // the repeated submission is not acknowledged
    [...ids.slice(0, -1), ids[1]], // right length, second record counted twice
    [...ids, ids[0]], // over-acknowledged
  ];
  for (const acked of wrong) {
    const body = { contract_version: 1, results: acked.map((id) => ({ id, status: "inserted" })) };
    const { handler } = setup({ commit: () => Promise.resolve({ status: 200, body }) });
    const response = await handler(request(batch));
    const reply = await response.json();
    assert(response.status === 503 && reply.error.retryable === true && !("results" in reply));
  }
});

Deno.test("documented RPC failures keep their status; unknown RPC statuses become 503", async () => {
  const error = { code: "id_conflict", retryable: false, record_id: null, field: null };
  for (const status of [400, 403, 409, 422, 401, 413, 429, 500]) {
    const { handler } = setup({
      commit: () => Promise.resolve({ status, body: { contract_version: 1, error } }),
    });
    const response = await handler(request());
    const reply = await response.json();
    if ([400, 403, 409, 422].includes(status)) {
      assert(response.status === status && reply.error.retryable === false);
    } else {
      assert(response.status === 503 && reply.error.code === "sync_unavailable");
      assert(reply.error.retryable === true);
    }
    assert(!("results" in reply));
  }
});
