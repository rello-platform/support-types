# @rello-platform/support-types

Canonical Zod schemas + TypeScript types for the Rello platform Support Layer 1 contract. Shared by Rello (the canonical receiver at `POST /api/support/sync`) and every spoke that originates support tickets.

Importing this package makes a contract drift a **compile error** in every consumer, instead of a silent 4xx at runtime.

## Install

```bash
npm install "github:rello-platform/support-types#v0.1.0"
```

## Usage

### Spoke side — calling the receiver

```ts
import { SupportSyncRequestSchema, type SupportSyncRequest } from "@rello-platform/support-types";
import { SUPPORT_WRITE } from "@rello-platform/permissions";

const body: SupportSyncRequest = {
  sourceApp: "homeready",
  externalTicketId: localTicket.id,
  externalMessageId: localTicket.firstMessageId, // required since v0.4.0
  externalTicketUrl: `${process.env.HR_PUBLIC_URL}/admin/support/${localTicket.id}`,
  tenantId: localTicket.tenantId,
  subject: localTicket.subject,
  description: localTicket.body,
  leadId: localTicket.leadId,
  attachments: localTicket.attachments,
  metadata: { page: req.headers.referer },
  reporterEmail: req.user.email,
  reporterName: req.user.name,
  spokeEmailsReporter: true, // required since v0.5.0, as is reporterEmail; see "Reporter email and the acknowledgement"
  createdAt: localTicket.createdAt.toISOString(),
};

// Pre-flight validate before sending; surfaces shape errors as compile/runtime
// errors in your own surface instead of as 400s from Rello.
const parsed = SupportSyncRequestSchema.parse(body);

const res = await fetch(`${RELLO_API_URL}/api/support/sync`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.HOMEREADY_TO_RELLO_API_KEY}`,
  },
  body: JSON.stringify(parsed),
});
```

### Rello side — the receiver

```ts
import { SupportSyncRequestSchema, formatTicketNumber } from "@rello-platform/support-types";

const parse = SupportSyncRequestSchema.safeParse(await req.json());
if (!parse.success) {
  return NextResponse.json({ error: "Invalid body", details: parse.error.flatten() }, { status: 400 });
}
```

## Idempotency and message identity

`(sourceApp, externalTicketId)` names the ticket: it is a composite unique on Rello's canonical `SupportTicket` model.

`externalMessageId` (v0.4.0) names one message. It is the spoke's own id, up to 128 characters, not blank, and never changes: a retry resends the same value. It is required on the request that opens a ticket (`SupportSyncRequestSchema`) and on every later message (`SupportSyncMessageRequestSchema`):

```ts
import { SupportSyncMessageRequestSchema, type SupportSyncMessageRequest } from "@rello-platform/support-types";

const message: SupportSyncMessageRequest = {
  externalTicketId: localTicket.id,
  externalMessageId: localMessage.id,
  content: localMessage.body,
  fromEmail: localMessage.authorEmail, // optional
  createdAt: localMessage.createdAt.toISOString(),
};
```

The receiver side of this contract (replay keyed on `sourceApp:externalMessageId`, and `POST /api/support/sync/messages`) is adopted by Rello separately (Support System unit U3b). Publishing these schemas doesn't add the route.

## Reporter email and the acknowledgement

Since v0.5.0, two fields on `SupportSyncRequestSchema`, the request that opens a ticket, are required:

- `reporterEmail`: every public reply the hub makes on a synced ticket is an email to this address.
- `spokeEmailsReporter` (boolean): who sends the acknowledgement, and nothing else. `true`: the spoke sends it. `false`: the hub sends it.

Follow-up messages carry neither. Rello adopts the receiver side separately (Support System unit U3b); publishing these schemas sends no email.

## Subject of ticket — exactly one of leadId or userId, with one exception

`leadId` *or* `userId`. Validated server-side via `.superRefine()` on the schema. Tickets are either *about* a lead (customer-facing issue) or *from* a user (admin/agent issue). Both is rejected with 400, and so is neither, except as below.

**Platform-tenant exception (v0.5.0).** A request may carry neither only when `tenantId` is `PLATFORM_TENANT_ID` (from `@rello-platform/slugs`) and `reporterEmail` is set. This is for a spoke with no real tenant to send; import the constant, don't type its value. The match is exact. A receiver on an earlier version refuses such a request.

`@rello-platform/slugs` is a runtime dependency since v0.5.0, for that constant.

## Reading a stored ticket number (v0.6.0)

A stored ticket number is `RELLO-NNNNNN` (minted before the rename) or `RALLY-NNNNNN` (after), six or more digits. `ticketSequence` returns the integer, or `null` for anything else, so a help bubble can show `#10` without its own parser:

```ts
import { ticketSequence, isStoredTicketNumber, STORED_TICKET_NUMBER_RE } from "@rello-platform/support-types";

ticketSequence("RALLY-000010"); // 10
ticketSequence("rally-000010"); // null: not a stored number, so show no reference
```

`STORED_TICKET_NUMBER_RE` is the one pattern: `SupportSyncResponseSchema.ticketNumber` uses it too. Its group 1 is the prefix and group 2 the digits. It carries no `g` flag, so it holds no `lastIndex` state; keep it that way. These helpers never write a brand name: the customer-facing wording stays with the caller.

## Permission scope

Callers MUST hold `support:write` (slug `SUPPORT_WRITE` from `@rello-platform/permissions`). The auth header is `Authorization: Bearer rello_<ApiKey>`.

## Provenance

- Spec: `ANSWERS.md` Q3.1 lock body, Platform Admin Build, 2026-05-12.
- Build dispatch: `PA-CLOSEOUT-SUPPORT-LAYER1-012`.

## Versioning

Semver. Minor bumps add fields backward-compatibly; major bumps rename / remove. Consumers pin to a tag (e.g. `#v0.1.0`).

**Exceptions (pre-1.0):** on `SupportSyncRequestSchema`, v0.4.0 added the *required* field `externalMessageId`; v0.5.0 adds the required field `spokeEmailsReporter` and makes `reporterEmail`, optional until then, required. A caller that builds the old shape stops type-checking, and the schema rejects its body.
