import type { WireRecord } from "../_shared/logbook_contract.ts";

const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const only = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).every((key) => keys.includes(key));

/**
 * Check the atomic RPC boundary before acknowledging anything to a device.
 * This checks reply integrity, not durability: PostgreSQL must still commit first.
 * Compare UUIDs case-insensitively; PostgreSQL emits canonical lowercase UUIDs.
 * Repeated input IDs are legal retries, so compare multisets rather than sets.
 */
export function validCommitReply(status: number, body: unknown, records: WireRecord[]): boolean {
  if (!object(body) || body.contract_version !== 1) return false;
  const counts = new Map<string, number>();
  for (const { data } of records) {
    const id = data.id.toLowerCase();
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  if (status === 200) {
    if (
      !only(body, ["contract_version", "results"]) || !Array.isArray(body.results) ||
      body.results.length !== records.length
    ) {
      return false;
    }
    for (const result of body.results) {
      if (
        !object(result) || !only(result, ["id", "status"]) || typeof result.id !== "string" ||
        typeof result.status !== "string" ||
        !["inserted", "already_present"].includes(result.status)
      ) return false;
      const id = result.id.toLowerCase();
      const remaining = counts.get(id) ?? 0;
      if (remaining === 0) return false;
      counts.set(id, remaining - 1);
    }
    return true;
  }
  if (
    ![400, 403, 409, 422].includes(status) || !only(body, ["contract_version", "error"]) ||
    !object(body.error)
  ) {
    return false;
  }
  const error = body.error;
  return only(error, ["code", "retryable", "record_id", "field"]) &&
    typeof error.code === "string" && /^[a-z][a-z0-9_]*$/.test(error.code) &&
    error.retryable === false &&
    (error.record_id === null ||
      (typeof error.record_id === "string" && counts.has(error.record_id.toLowerCase()))) &&
    (error.field === null || typeof error.field === "string");
}
