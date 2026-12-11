import {
  ContractError,
  validateLogbookBatch,
  type ValidationLimits,
} from "../_shared/logbook_contract.ts";
import { readBearerToken, readBoundedJson, RequestInputError } from "../_shared/request_input.ts";
import { validCommitReply } from "./commit_reply.ts";
import type { RateLimiter } from "./rate_limit.ts";

type CommitReply = { status: number; body: unknown };
export type SyncDependencies = {
  enabled: boolean;
  maxBytes: number;
  limits: ValidationLimits;
  /** Whole-request budget: credential check, body read, validation and commit. Configuration. */
  requestDeadlineMs: number;
  /** Optional per-device limiter. Disabled unless configured (PENDING T04). */
  rateLimit?: RateLimiter;
  verifyUser(token: string, signal: AbortSignal): Promise<string | null>;
  commit(userId: string, records: unknown[], signal: AbortSignal): Promise<CommitReply>;
};
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });
const error = (status: number, code: string, retryable = false, headers = {}) =>
  json(
    {
      contract_version: 1,
      error: { code, retryable, record_id: null, field: null },
    },
    status,
    headers,
  );

class DeadlineExceeded extends Error {}
class ClientGone extends Error {}

/** Settle with the operation, or reject as soon as the request is cancelled. */
function bounded<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return Promise.race([
    operation,
    new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }),
  ]);
}

/** No account enrolment, permissive CORS, invented defaults or success-before-commit. */
export function createSyncHandler(deps: SyncDependencies) {
  if (!Number.isSafeInteger(deps.requestDeadlineMs) || deps.requestDeadlineMs < 1) {
    throw new RangeError("requestDeadlineMs must be a positive safe integer");
  }
  return async (request: Request): Promise<Response> => {
    if (!deps.enabled) return error(503, "sync_not_enabled", false);
    if (request.method !== "POST") return error(405, "method_not_allowed");
    if (request.headers.has("origin")) return error(403, "browser_origin_not_allowed");
    // One cancellation signal for the whole request: the deadline or a client disconnect.
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new DeadlineExceeded()),
      deps.requestDeadlineMs,
    );
    const clientGone = () => controller.abort(new ClientGone());
    request.signal.addEventListener("abort", clientGone, { once: true });
    const signal = controller.signal;
    let committing = false;
    try {
      const userId = await bounded(
        deps.verifyUser(readBearerToken(request.headers), signal),
        signal,
      );
      if (!userId) return error(401, "invalid_credential");
      if (deps.rateLimit) {
        const decision = deps.rateLimit(userId);
        if (!decision.allowed) {
          return error(429, "rate_limited", true, {
            "retry-after": String(decision.retryAfterSeconds),
          });
        }
      }
      const batch = validateLogbookBatch(
        await bounded(readBoundedJson(request, deps.maxBytes, signal), signal),
        deps.limits,
      );
      // Never start a commit once the deadline has passed or the client has gone.
      if (signal.aborted) throw signal.reason;
      committing = true;
      // RPC rechecks current device state and scope under its transaction lock.
      const result = await bounded(deps.commit(userId, batch.records, signal), signal);
      if (!validCommitReply(result.status, result.body, batch.records)) {
        throw new Error("Invalid RPC reply");
      }
      return json(result.body, result.status);
    } catch (e) {
      if (e instanceof ContractError) return json(e.toJSON(), e.status);
      if (e instanceof RequestInputError) {
        // Mobile handles malformed inputs as 400; avoid introducing an unhandled 415.
        const status = e.status === 415 ? 400 : e.status;
        return error(status, e.code.toLowerCase());
      }
      // Cancelled before any commit started: nothing was written, so a retry is safe.
      if (!committing && (e instanceof DeadlineExceeded || e instanceof ClientGone)) {
        return error(503, "request_deadline_exceeded", true);
      }
      // A transport failure or deadline during commit has an unknown outcome.
      // Retrying unchanged IDs is safe. Never expose token, database error,
      // response body or user location data.
      return error(503, "sync_unavailable", true);
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", clientGone);
    }
  };
}
