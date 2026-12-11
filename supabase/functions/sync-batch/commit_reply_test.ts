import type { WireRecord } from "../_shared/logbook_contract.ts";
import { validCommitReply } from "./commit_reply.ts";

// T16: focused tests for the RPC acknowledgement guard. Synthetic IDs only.
function assert(v: unknown, message = "Assertion failed"): asserts v {
  if (!v) throw new Error(message);
}
const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const FOREIGN = "cccccccc-0000-4000-8000-000000000003";
const records = (...ids: string[]) =>
  ids.map((id) => ({ kind: "catch", data: { id } }) as unknown as WireRecord);
const ok = (...results: unknown[]) => ({ contract_version: 1, results });
const ack = (id: string, status = "inserted") => ({ id, status });
const failure = (overrides: Record<string, unknown> = {}) => ({
  contract_version: 1,
  error: { code: "scope_denied", retryable: false, record_id: null, field: null, ...overrides },
});

Deno.test("repeated input IDs need exactly one acknowledgement per submission", () => {
  const input = records(A, A, B);
  assert(validCommitReply(200, ok(ack(A), ack(A, "already_present"), ack(B)), input));
  // Reordered and canonical lower case from upper-case input are legitimate.
  assert(validCommitReply(200, ok(ack(B), ack(A, "already_present"), ack(A)), input));
  assert(validCommitReply(200, ok(ack(A), ack(A), ack(B)), records(A.toUpperCase(), A, B)));
  for (
    const wrong of [
      ok(ack(A), ack(B)), // one repeated submission unacknowledged
      ok(ack(A), ack(B), ack(B)), // right length, wrong multiset
      ok(ack(A), ack(A), ack(A)), // repeated ID over-acknowledged, B missing
      ok(ack(A), ack(A), ack(B), ack(A)), // extra acknowledgement
      ok(ack(A), ack(A), ack(FOREIGN)), // foreign ID in place of B
    ]
  ) {
    assert(!validCommitReply(200, wrong, input), JSON.stringify(wrong));
  }
});

Deno.test("malformed acknowledgement entries are rejected", () => {
  const input = records(A, B);
  for (
    const entry of [
      null,
      "inserted",
      [A, "inserted"],
      { id: A },
      { status: "inserted" },
      { id: 1, status: "inserted" },
      { id: A, status: null },
      { id: A, status: "INSERTED" },
      { id: A, status: "inserted", retryable: true },
    ]
  ) {
    assert(!validCommitReply(200, ok(entry, ack(B)), input), JSON.stringify(entry));
  }
  for (
    const body of [
      undefined,
      [],
      "ok",
      { contract_version: "1", results: [ack(A), ack(B)] },
      { contract_version: 1, results: { 0: ack(A), 1: ack(B), length: 2 } },
      { contract_version: 1 },
    ]
  ) {
    assert(!validCommitReply(200, body, input), JSON.stringify(body));
  }
});

Deno.test("only documented RPC statuses are accepted", () => {
  const input = records(A);
  for (const status of [201, 204, 401, 404, 413, 429, 500, 503, 0, 200.5, NaN]) {
    assert(!validCommitReply(status, failure(), input), `error status ${status}`);
    assert(!validCommitReply(status, ok(ack(A)), input), `success status ${status}`);
  }
  // A success body under an error status, or an error body under 200, is not trusted.
  assert(!validCommitReply(409, ok(ack(A)), input));
  assert(!validCommitReply(200, failure(), input));
  for (const status of [400, 403, 409, 422]) assert(validCommitReply(status, failure(), input));
});

Deno.test("error replies must be exact, non-retryable and reference submitted records", () => {
  const input = records(A, B);
  assert(validCommitReply(409, failure({ code: "id_conflict", record_id: A }), input));
  assert(validCommitReply(422, failure({ record_id: B.toUpperCase(), field: "trip_id" }), input));
  for (
    const body of [
      failure({ record_id: FOREIGN }),
      failure({ record_id: 7 }),
      failure({ retryable: true }),
      failure({ retryable: "false" }),
      failure({ field: 1 }),
      failure({ code: "" }),
      failure({ code: "Id_Conflict" }),
      failure({ code: "id conflict" }),
      failure({ detail: "relation libep_private.catches" }),
      { contract_version: 1, error: { code: "scope_denied", retryable: false } },
      { contract_version: 1, error: { code: "scope_denied", retryable: false, record_id: null } },
      { contract_version: 1, error: [] },
      { ...failure(), results: [] },
      { ...failure(), contract_version: 2 },
    ]
  ) {
    assert(!validCommitReply(403, body, input), JSON.stringify(body));
  }
});
