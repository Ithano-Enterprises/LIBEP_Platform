import { Ajv2020 } from "ajv/2020";
import schema from "../../../contract/v1/sync-batch.schema.json" with { type: "json" };
import api from "../../../contract/v1/openapi.json" with { type: "json" };
import cases from "../../../contract/fixtures/contract-cases.json" with { type: "json" };
import { ContractError, isDeviceTimestamp, validateLogbookBatch } from "./logbook_contract.ts";
import { createSyncHandler } from "../sync-batch/handler.ts";

// Test-only compiler. Production validation continues to use the existing validator.
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addFormat("date-time", isDeviceTimestamp);
const check = ajv.compile(schema);

for (const example of cases) {
  Deno.test(`published contract example: ${example.name}`, () => {
    const before = JSON.stringify(example.request);
    if (check(example.request) !== example.valid) {
      throw new Error(`Schema example disagrees: ${ajv.errorsText(check.errors)}`);
    }
    try {
      validateLogbookBatch(example.request, { maxRecords: 50, maxCrew: 24 });
      if (!example.valid) throw new Error("Runtime accepted a published invalid example");
    } catch (error) {
      if (example.valid || !(error instanceof ContractError)) throw error;
      if (
        error.status !== example.status ||
        (example.field !== null && error.field !== example.field)
      ) throw new Error("Runtime error disagrees with published example");
    }
    if (JSON.stringify(example.request) !== before) throw new Error("Example was mutated");
  });
}

Deno.test("OpenAPI embedded requests match current validator and JSON Schema", () => {
  const operation = api.paths["/sync-batch"].post;
  for (const example of Object.values(operation.requestBody.content["application/json"].examples)) {
    if (!check(example.value)) throw new Error(ajv.errorsText(check.errors));
    validateLogbookBatch(example.value, { maxRecords: 50, maxCrew: 24 });
  }
  if (
    operation["x-persisted-record-kinds"].includes("catch_correction") ||
    !operation["x-disabled-record-kinds"].includes("catch_correction")
  ) throw new Error("Contract must not advertise correction persistence");
});

Deno.test("actual handler responses conform to the published success and error schemas", async () => {
  const success = ajv.compile({ ...schema, $ref: "#/$defs/Success" });
  const failure = ajv.compile({ ...schema, $ref: "#/$defs/Error" });
  const handler = createSyncHandler({
    enabled: true,
    maxBytes: 100000,
    limits: { maxRecords: 50, maxCrew: 24 },
    requestDeadlineMs: 5000,
    verifyUser: () => Promise.resolve("00000000-0000-4000-8000-000000000101"),
    // Injected transaction boundary: this validates wire responses, not persistence.
    commit: (_user, records) =>
      Promise.resolve({
        status: 200,
        body: {
          contract_version: 1,
          results: records.map((r) => ({
            id: (r as { data: { id: string } }).data.id,
            status: "inserted",
          })),
        },
      }),
  });
  for (const example of cases.filter((c) => !c.name.includes("correction-shape"))) {
    const response = await handler(
      new Request("http://localhost/sync-batch", {
        method: "POST",
        headers: { authorization: "Bearer test-only", "content-type": "application/json" },
        body: JSON.stringify(example.request),
      }),
    );
    const validate = example.valid ? success : failure;
    if (example.valid !== (response.status === 200) || !validate(await response.json())) {
      throw new Error(`Handler/schema disagree for ${example.name}`);
    }
  }
});

// T05: every published response example is schema-valid, and the real handler produces
// exactly those bodies (and documented headers) for the corresponding situations.
type Example = { value: unknown };
type Responses = Record<
  string,
  {
    headers?: Record<string, unknown>;
    content: { "application/json": { examples?: Record<string, Example> } };
  }
>;
const responses = api.paths["/sync-batch"].post.responses as unknown as Responses;
const published = (status: string, name: string) => {
  const value = responses[status]?.content["application/json"].examples?.[name]?.value;
  if (!value) throw new Error(`OpenAPI has no ${status} example named ${name}`);
  return value;
};

Deno.test("published response examples conform to the response schemas", () => {
  const success = ajv.compile({ ...schema, $ref: "#/$defs/Success" });
  const failure = ajv.compile({ ...schema, $ref: "#/$defs/Error" });
  let count = 0;
  for (const [status, response] of Object.entries(responses)) {
    for (const example of Object.values(response.content["application/json"].examples ?? {})) {
      const validate = status === "200" ? success : failure;
      if (!validate(example.value)) {
        throw new Error(`${status}: ${ajv.errorsText(validate.errors)}`);
      }
      count++;
    }
  }
  if (count < 5) throw new Error("Expected published response examples");
  if (!responses["429"]?.headers?.["Retry-After"]) throw new Error("429 must document Retry-After");
});

Deno.test("actual handler resource-control responses equal the published examples", async () => {
  const user = "00000000-0000-4000-8000-000000000101";
  const batch = cases.find((c) => c.valid)!.request;
  const base = {
    enabled: true,
    maxBytes: 100000,
    limits: { maxRecords: 50, maxCrew: 24 },
    requestDeadlineMs: 30,
    verifyUser: () => Promise.resolve(user),
    commit: (_u: string, records: unknown[]) =>
      Promise.resolve({
        status: 200,
        body: {
          contract_version: 1,
          results: records.map((r) => ({
            id: (r as { data: { id: string } }).data.id,
            status: "inserted",
          })),
        },
      }),
  };
  const send = (body: BodyInit = JSON.stringify(batch)) =>
    new Request("http://localhost/sync-batch", {
      method: "POST",
      headers: { authorization: "Bearer test-only", "content-type": "application/json" },
      body,
    });
  const stalled = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode("{"));
    },
  });
  const limited = createSyncHandler({
    ...base,
    rateLimit: () => ({ allowed: false, retryAfterSeconds: 7 }),
  });
  const scenarios: [string, string, Promise<Response>][] = [
    ["413", "body_too_large", createSyncHandler({ ...base, maxBytes: 10 })(send())],
    ["429", "rate_limited", limited(send())],
    ["503", "request_deadline_exceeded", createSyncHandler(base)(send(stalled))],
    [
      "503",
      "sync_unavailable",
      createSyncHandler({ ...base, commit: () => Promise.reject(new Error("down")) })(send()),
    ],
    ["503", "sync_not_enabled", createSyncHandler({ ...base, enabled: false })(send())],
  ];
  for (const [status, name, pending] of scenarios) {
    const response = await pending;
    const body = await response.json();
    if (
      String(response.status) !== status ||
      JSON.stringify(body) !== JSON.stringify(published(status, name))
    ) throw new Error(`Handler disagrees with published ${status} ${name}`);
    if (status === "429" && response.headers.get("retry-after") !== "7") {
      throw new Error("Handler did not send Retry-After");
    }
  }
});
