// Support System U0b (spec SUPPORT SYSTEM _SPEC-FEATURE.md §D2 step 1, finding SA-04): every message a spoke
// sends carries its own immutable id. Rello's APP_SYNC receipt key is `${sourceApp}:${externalMessageId}`, so a
// second message on one ticket is never read as a replay of the first. `(sourceApp, externalTicketId)` still
// names the ticket; externalMessageId names the message.
//
// The package is imported as a namespace so a missing export fails its own tests, one by one, rather than the
// whole file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLATFORM_TENANT_ID } from "@rello-platform/slugs";
import * as pkg from "./index";

type Issue = { path: Array<string | number>; code: string };
type Parsed = { success: true; data: Record<string, unknown> } | { success: false; error: { issues: Issue[] } };
type Schema = { safeParse(input: unknown): Parsed };

const firstMessage = {
  sourceApp: "home-ready",
  externalTicketId: "hr-ticket-1",
  externalMessageId: "hr-message-1",
  tenantId: "tenant-1",
  subject: "Cannot open my file",
  description: "The page stays blank.",
  userId: "user-1",
  reporterEmail: "reporter@example.com",
  spokeEmailsReporter: true,
  createdAt: "2026-11-28T21:00:00.000Z",
};

const followUp = {
  externalTicketId: "hr-ticket-1",
  externalMessageId: "hr-message-2",
  content: "It is still blank today.",
  fromEmail: "reporter@example.com",
  createdAt: "2026-11-28T22:00:00.000Z",
};

const without = (source: object, key: string): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...source };
  delete copy[key];
  return copy;
};

function requestSchema(): Schema {
  return pkg.SupportSyncRequestSchema as unknown as Schema;
}

function messageSchema(): Schema {
  const schema = (pkg as unknown as Record<string, unknown>).SupportSyncMessageRequestSchema;
  assert.ok(schema, "SupportSyncMessageRequestSchema is not exported from the package entry");
  return schema as Schema;
}

/** The parse failed, and the ONLY field it complains about is `field`: no other defect can satisfy this. */
function assertRejectedFor(result: Parsed, field: string, label: string): void {
  assert.equal(result.success, false, `${label}: expected the parse to fail`);
  if (result.success) return;
  assert.deepEqual([...new Set(result.error.issues.map((i) => i.path.join(".")))], [field], `${label}: failing fields`);
}

function assertAccepted(result: Parsed, label: string): Record<string, unknown> {
  assert.equal(result.success, true, `${label}: ${result.success ? "" : JSON.stringify(result.error.issues)}`);
  return result.success ? result.data : {};
}

// ─── SupportSyncRequestSchema — the ticket's first message ──────────────────

test("sync request: without externalMessageId it fails, naming that field", () => {
  assertRejectedFor(requestSchema().safeParse(without(firstMessage, "externalMessageId")), "externalMessageId", "missing");
});

test("sync request: with externalMessageId it passes and the id comes through", () => {
  const data = assertAccepted(requestSchema().safeParse(firstMessage), "with id");
  assert.equal(data.externalMessageId, "hr-message-1");
});

test("sync request: an empty or whitespace-only externalMessageId fails", () => {
  for (const id of ["", " ", "   \t\n "]) {
    assertRejectedFor(requestSchema().safeParse({ ...firstMessage, externalMessageId: id }), "externalMessageId", JSON.stringify(id));
  }
});

test("sync request: externalMessageId has externalTicketId's limit, 128", () => {
  assertAccepted(requestSchema().safeParse({ ...firstMessage, externalMessageId: "m".repeat(128) }), "128");
  assertRejectedFor(requestSchema().safeParse({ ...firstMessage, externalMessageId: "m".repeat(129) }), "externalMessageId", "129");
});

test("sync request: the id is checked, never rewritten", () => {
  const data = assertAccepted(requestSchema().safeParse({ ...firstMessage, externalMessageId: " padded-id " }), "padded");
  assert.equal(data.externalMessageId, " padded-id ");
});

test("sync request: exactly one of leadId or userId is still required", () => {
  assertRejectedFor(requestSchema().safeParse(without(firstMessage, "userId")), "leadId", "neither");
  assertRejectedFor(requestSchema().safeParse({ ...firstMessage, leadId: "lead-1" }), "userId", "both");
});

// ─── spokeEmailsReporter and reporterEmail (U0c, SA-101, SA-125) ────────────
//
// `spokeEmailsReporter` says who sends the acknowledgement, and nothing else: `true` the spoke, `false` the hub.
// Every public hub reply on a synced ticket is an email from the hub, so every create must carry `reporterEmail`,
// whatever the flag says.

test("spokeEmailsReporter: a request without it is refused, naming that field", () => {
  assertRejectedFor(requestSchema().safeParse(without(firstMessage, "spokeEmailsReporter")), "spokeEmailsReporter", "absent");
});

test("spokeEmailsReporter: only a real boolean counts", () => {
  for (const value of ["true", "false", 1, 0, null, ""]) {
    assertRejectedFor(requestSchema().safeParse({ ...firstMessage, spokeEmailsReporter: value }), "spokeEmailsReporter", JSON.stringify(value));
  }
});

test("reporterEmail: a create without it is refused when the spoke sends the acknowledgement (true)", () => {
  assertRejectedFor(requestSchema().safeParse({ ...without(firstMessage, "reporterEmail"), spokeEmailsReporter: true }), "reporterEmail", "true, no address");
});

test("reporterEmail: a create without it is refused when the hub sends the acknowledgement (false)", () => {
  assertRejectedFor(requestSchema().safeParse({ ...without(firstMessage, "reporterEmail"), spokeEmailsReporter: false }), "reporterEmail", "false, no address");
});

test("reporterEmail: empty, malformed or null is refused with either value", () => {
  for (const spokeEmailsReporter of [true, false]) {
    for (const reporterEmail of ["", "   ", "not-an-email", null]) {
      assertRejectedFor(requestSchema().safeParse({ ...firstMessage, spokeEmailsReporter, reporterEmail }), "reporterEmail", `${spokeEmailsReporter} ${JSON.stringify(reporterEmail)}`);
    }
  }
});

test("true and false are both accepted with an address, and both fields come through", () => {
  for (const spokeEmailsReporter of [true, false]) {
    const data = assertAccepted(requestSchema().safeParse({ ...firstMessage, spokeEmailsReporter }), String(spokeEmailsReporter));
    assert.equal(data.spokeEmailsReporter, spokeEmailsReporter);
    assert.equal(data.reporterEmail, "reporter@example.com");
  }
});

test("a follow-up needs neither field, and keeps neither", () => {
  const data = assertAccepted(messageSchema().safeParse({ ...followUp, spokeEmailsReporter: false, reporterEmail: "x@example.com" }), "follow-up with stray fields");
  assert.equal("spokeEmailsReporter" in data, false);
  assert.equal("reporterEmail" in data, false);
});

// ─── SupportSyncMessageRequestSchema — a follow-up on the same ticket ───────

test("message request: a valid follow-up passes with every field intact", () => {
  assert.deepEqual(assertAccepted(messageSchema().safeParse(followUp), "follow-up"), followUp);
});

test("message request: fromEmail is optional, and must be an email when present", () => {
  assertAccepted(messageSchema().safeParse(without(followUp, "fromEmail")), "no fromEmail");
  assertRejectedFor(messageSchema().safeParse({ ...followUp, fromEmail: "not-an-email" }), "fromEmail", "bad email");
});

test("message request: an empty, whitespace-only, missing or over-long externalMessageId fails", () => {
  for (const id of ["", "   ", "m".repeat(129)]) {
    assertRejectedFor(messageSchema().safeParse({ ...followUp, externalMessageId: id }), "externalMessageId", `${id.length} chars`);
  }
  assertRejectedFor(messageSchema().safeParse(without(followUp, "externalMessageId")), "externalMessageId", "missing");
});

test("message request: a missing, empty or over-long externalTicketId fails", () => {
  const schema = messageSchema();
  assertRejectedFor(schema.safeParse(without(followUp, "externalTicketId")), "externalTicketId", "missing");
  assertRejectedFor(schema.safeParse({ ...followUp, externalTicketId: "" }), "externalTicketId", "empty");
  assertRejectedFor(schema.safeParse({ ...followUp, externalTicketId: "t".repeat(129) }), "externalTicketId", "129");
});

test("message request: a bad or missing createdAt fails; an offset datetime passes", () => {
  const schema = messageSchema();
  for (const createdAt of ["yesterday", "2026-11-28", "2026-11-28T22:00:00", "2026-13-40T22:00:00Z", "", 1795903200000, null]) {
    assertRejectedFor(schema.safeParse({ ...followUp, createdAt }), "createdAt", JSON.stringify(createdAt));
  }
  assertRejectedFor(schema.safeParse(without(followUp, "createdAt")), "createdAt", "missing");
  assertAccepted(schema.safeParse({ ...followUp, createdAt: "2026-11-28T15:00:00-07:00" }), "offset");
});

test("message request: content has description's limits, 1 to 50,000", () => {
  const schema = messageSchema();
  assertRejectedFor(schema.safeParse({ ...followUp, content: "" }), "content", "empty");
  assertRejectedFor(schema.safeParse(without(followUp, "content")), "content", "missing");
  assertAccepted(schema.safeParse({ ...followUp, content: "c".repeat(50_000) }), "50,000");
  assertRejectedFor(schema.safeParse({ ...followUp, content: "c".repeat(50_001) }), "content", "50,001");
});

// ─── Unchanged ──────────────────────────────────────────────────────────────

// ─── The ticket number (v0.5.1) ─────────────────────────────────────────────
//
// New tickets are numbered `RALLY-NNNNNN`; tickets numbered earlier stay `RELLO-NNNNNN` and are never rewritten
// (Rallyroo ruling, 2026-11-29), so a reply from the hub may carry either prefix.

const ticketResponse = { relloTicketId: "t1", status: "CREATED", url: "https://example.com/t1" };

function responseSchema(): Schema {
  return pkg.SupportSyncResponseSchema as unknown as Schema;
}

function assertTicketNumberAccepted(ticketNumber: string): void {
  assertAccepted(responseSchema().safeParse({ ...ticketResponse, ticketNumber }), ticketNumber);
}

function assertTicketNumberRefused(ticketNumber: string): void {
  assertRejectedFor(responseSchema().safeParse({ ...ticketResponse, ticketNumber }), "ticketNumber", ticketNumber);
}

// SA-121: the number grows past six digits.
test("response ticketNumber accepts RALLY- with six and seven digits", () => {
  assertTicketNumberAccepted("RALLY-000001");
  assertTicketNumberAccepted("RALLY-1234567");
});

test("response ticketNumber still accepts RELLO- with six and seven digits", () => {
  assertTicketNumberAccepted("RELLO-000001");
  assertTicketNumberAccepted("RELLO-1234567");
});

// SA-121: nothing may come before the prefix, or after the digits.
test("response ticketNumber refuses anything before either prefix", () => {
  assertTicketNumberRefused("xRALLY-000001");
  assertTicketNumberRefused("xRELLO-000001");
});

test("response ticketNumber refuses anything after the digits, for either prefix", () => {
  assertTicketNumberRefused("RALLY-000001x");
  assertTicketNumberRefused("RELLO-000001x");
});

test("response ticketNumber refuses five digits, another case, and any other prefix", () => {
  for (const ticketNumber of ["RALLY-00001", "RELLO-00001", "rally-000001", "RALLYX-000001", "HB-000001"]) {
    assertTicketNumberRefused(ticketNumber);
  }
});

test("formatTicketNumber builds a new ticket's RALLY- number, and the response schema accepts it", () => {
  assert.equal(pkg.formatTicketNumber(1), "RALLY-000001");
  assert.equal(pkg.formatTicketNumber(1234567), "RALLY-1234567");
  assertTicketNumberAccepted(pkg.formatTicketNumber(1));
  for (const sequence of [0, -1, 1.5, Number.NaN]) {
    assert.throws(() => pkg.formatTicketNumber(sequence), /positive integer/, String(sequence));
  }
});

// ─── The platform-tenant subject exception (U0c (a)) ────────────────────────
//
// A ticket normally names exactly one subject, `leadId` or `userId`. A spoke with no real tenant files under
// `PLATFORM_TENANT_ID` (PreQual-Pro, spec U12c) and may name neither: the reporter's address identifies who asked.
// The id comes from `@rello-platform/slugs`, never typed here.

const neither = {
  sourceApp: "example-app", externalTicketId: "t1", externalMessageId: "m1", subject: "s", description: "d",
  spokeEmailsReporter: false, reporterEmail: "reporter@example.com", createdAt: "2026-11-28T21:00:00.000Z",
};
const failingFields = (input: unknown): string[] => {
  const r = requestSchema().safeParse(input);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => i.path.join(".")))];
};

test("(a) accept: platform tenant, reporterEmail, neither leadId nor userId", () => {
  assert.deepEqual(failingFields({ ...neither, tenantId: PLATFORM_TENANT_ID }), []);
});

test("(a) refuse: platform tenant with neither id and no reporterEmail", () => {
  // reporterEmail is required on every create (amendment 038), so the field itself refuses it.
  const { reporterEmail: _drop, ...noAddress } = neither;
  for (const spokeEmailsReporter of [true, false]) {
    assert.ok(failingFields({ ...noAddress, spokeEmailsReporter, tenantId: PLATFORM_TENANT_ID }).includes("reporterEmail"), `flag ${spokeEmailsReporter}`);
  }
});

test("(a) accept: the platform exception holds for either spokeEmailsReporter value", () => {
  for (const spokeEmailsReporter of [true, false]) {
    assert.deepEqual(failingFields({ ...neither, spokeEmailsReporter, tenantId: PLATFORM_TENANT_ID }), [], `flag ${spokeEmailsReporter}`);
  }
});

test("(a) refuse: any other tenant with neither id, near-misses included", () => {
  for (const tenantId of ["tenant-1", `${PLATFORM_TENANT_ID} `, PLATFORM_TENANT_ID.toUpperCase(), `${PLATFORM_TENANT_ID}x`]) {
    assert.deepEqual(failingFields({ ...neither, tenantId }), ["leadId"], JSON.stringify(tenantId));
  }
});

test("(a) refuse: both ids, for the platform tenant and any other", () => {
  for (const tenantId of [PLATFORM_TENANT_ID, "tenant-1"]) {
    assert.deepEqual(failingFields({ ...neither, tenantId, leadId: "l1", userId: "u1" }), ["userId"], tenantId);
  }
});

test("(a) unchanged: exactly one id is accepted, for the platform tenant and any other", () => {
  for (const tenantId of [PLATFORM_TENANT_ID, "tenant-1"]) {
    assert.deepEqual(failingFields({ ...neither, tenantId, leadId: "l1" }), [], `${tenantId} lead`);
    assert.deepEqual(failingFields({ ...neither, tenantId, userId: "u1" }), [], `${tenantId} user`);
  }
});
