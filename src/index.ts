/**
 * Canonical Support Layer 1 contract types + zod schemas for the Rello ecosystem.
 *
 * Single source of truth for `POST /api/support/sync` request/response shapes.
 * Shared by Rello (canonical receiver) and all 10 spokes (callers). Importing
 * this package makes a contract drift a **compile error** in every consumer
 * instead of a silent 4xx at runtime.
 *
 * Sourcing: shape is lifted verbatim from `ANSWERS.md` Q3.1 lock body (Platform
 * Admin Build, 2026-05-12). `(sourceApp, externalTicketId)` names the ticket, a
 * composite unique on Rello's canonical `SupportTicket` model. Since v0.4.0
 * `externalMessageId` names each message, so a spoke's second message on a
 * ticket is never mistaken for a replay of its first (Support System SA-04).
 *
 * Permission scope: callers MUST hold `support:write` (slug `SUPPORT_WRITE` from
 * `@rello-platform/permissions`). Auth: `Authorization: Bearer rello_<key>`.
 *
 * Q3.1 cross-link — auto-detection of `category` and `priority` happens ONCE on
 * Rello's side. Spokes MAY pass them as hints; Rello is authoritative.
 */

import { PLATFORM_TENANT_ID } from "@rello-platform/slugs";
import { z } from "zod";

// ─── Enums ──────────────────────────────────────────────────────────────────

// Mirrors Rello's `enum TicketCategory` in `prisma/schema.prisma`.
// Rello's enum is authoritative; this package mirrors it.
export const TICKET_CATEGORIES = [
  "ACCOUNT",
  "LEADS",
  "TECHNICAL",
  "BILLING",
  "FEATURE",
  "OTHER",
] as const;

export const TicketCategorySchema = z.enum(TICKET_CATEGORIES);
export type TicketCategory = z.infer<typeof TicketCategorySchema>;

export const TICKET_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

export const TicketPrioritySchema = z.enum(TICKET_PRIORITIES);
export type TicketPriority = z.infer<typeof TicketPrioritySchema>;

// Mirrors Rello's `enum TicketStatus`.
export const TICKET_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_ON_USER",
  "WAITING_ON_THIRD_PARTY",
  "RESOLVED",
  "CLOSED",
] as const;

export const TicketStatusSchema = z.enum(TICKET_STATUSES);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

// ─── Attachment shape ───────────────────────────────────────────────────────

export const TicketAttachmentSchema = z.object({
  url: z.string().url(),
  filename: z.string().min(1).max(512),
  mimeType: z.string().min(1).max(128),
  sizeBytes: z.number().int().nonnegative().max(50 * 1024 * 1024),
});
export type TicketAttachment = z.infer<typeof TicketAttachmentSchema>;

// ─── Message identity ───────────────────────────────────────────────────────

// The spoke's own id for ONE message, immutable: a retry resends the same id.
// Rello's replay key is `${sourceApp}:${externalMessageId}`. A blank id is
// refused, but the value is never trimmed or otherwise rewritten, because two
// different ids must not collapse into one key.
const ExternalMessageIdSchema = z
  .string()
  .min(1)
  .max(128)
  .refine((id) => id.trim().length > 0, { message: "externalMessageId must not be blank" });

// ─── Request — POST /api/support/sync body ──────────────────────────────────
//
// Opens a ticket with its first message. `(sourceApp, externalTicketId)` names
// the ticket; `externalMessageId` names that first message. Later messages use
// `SupportSyncMessageRequestSchema`.
//
// Subject of ticket: exactly one of `leadId` or `userId` MUST be present, with
// one exception: a request whose `tenantId` is `PLATFORM_TENANT_ID` and that has
// a `reporterEmail` may carry neither (a spoke with no real tenant has no lead or
// user to name). Both is always refused. Validated via `.superRefine()` below.
//
// Reporter email: every create carries `reporterEmail`, because the hub emails
// every public reply on a synced ticket to it. `spokeEmailsReporter` decides one
// thing only, who sends the acknowledgement: true the spoke, false the hub.

export const SupportSyncRequestSchema = z
  .object({
    sourceApp: z
      .string()
      .min(1)
      .max(64)
      .describe(
        "Canonical platform slug of the spoke that originated the ticket. MUST match `@rello-platform/slugs` `APP_SLUGS`."
      ),
    externalTicketId: z
      .string()
      .min(1)
      .max(128)
      .describe("Spoke's local ticket ID. Combines with `sourceApp` for server-side idempotency."),
    externalMessageId: ExternalMessageIdSchema.describe(
      "Spoke's immutable ID for the ticket's first message. A retry resends the same value."
    ),
    externalTicketUrl: z.string().url().optional(),
    tenantId: z.string().min(1).max(128),

    subject: z.string().min(1).max(200),
    description: z.string().min(1).max(50_000),
    category: TicketCategorySchema.optional(),
    priority: TicketPrioritySchema.optional(),

    leadId: z.string().min(1).max(128).optional(),
    userId: z.string().min(1).max(128).optional(),

    attachments: z.array(TicketAttachmentSchema).max(20).optional(),
    metadata: z.record(z.unknown()).optional(),
    reporterEmail: z
      .string()
      .email()
      .describe("Where the hub emails every public reply on this ticket."),
    reporterName: z.string().min(1).max(200).optional(),
    spokeEmailsReporter: z
      .boolean()
      .describe(
        "Who sends the acknowledgement. True: the spoke does. False: the hub does. Set when the ticket is created."
      ),
    createdAt: z.string().datetime({ offset: true }),
  })
  .superRefine((data, ctx) => {
    const hasLead = typeof data.leadId === "string" && data.leadId.length > 0;
    const hasUser = typeof data.userId === "string" && data.userId.length > 0;
    const platformSubject =
      !hasLead && !hasUser && data.tenantId === PLATFORM_TENANT_ID && Boolean(data.reporterEmail);
    if (hasLead === hasUser && !platformSubject) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Exactly one of `leadId` or `userId` must be provided",
        path: hasLead && hasUser ? ["userId"] : ["leadId"],
      });
    }
  });

export type SupportSyncRequest = z.infer<typeof SupportSyncRequestSchema>;

// ─── Request — POST /api/support/sync/messages body ─────────────────────────
//
// One later message on a ticket the spoke has already opened. The body carries
// no `sourceApp`: the receiver takes it from the caller's credential, then finds
// the ticket by `(sourceApp, externalTicketId)`.

export const SupportSyncMessageRequestSchema = z.object({
  externalTicketId: z
    .string()
    .min(1)
    .max(128)
    .describe("Spoke's local ticket ID, the same value the ticket was opened with."),
  externalMessageId: ExternalMessageIdSchema.describe(
    "Spoke's immutable ID for this message. A retry resends the same value."
  ),
  content: z.string().min(1).max(50_000),
  fromEmail: z.string().email().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export type SupportSyncMessageRequest = z.infer<typeof SupportSyncMessageRequestSchema>;

// ─── Stored ticket number (v0.6.0) ──────────────────────────────────────────

/**
 * Every stored ticket number, either prefix: `^(RELLO|RALLY)-(\d{6,})$`. Group 1 is the prefix, group 2 the digits.
 * `SupportSyncResponseSchema.ticketNumber` and the helpers below share this one pattern. Same match set as Rello's
 * `STORED_TICKET_NUMBER_RE` (src/lib/support/ticket-ref.ts).
 *
 * Never add the `g` or `y` flag: a global RegExp keeps `lastIndex` between `.test()` calls and answers differently
 * the second time. Treat it as read-only.
 */
export const STORED_TICKET_NUMBER_RE: RegExp = /^(RELLO|RALLY)-(\d{6,})$/;

// ─── Response — POST /api/support/sync return ───────────────────────────────

export const SupportSyncResponseSchema = z.object({
  relloTicketId: z.string().min(1),
  // New tickets are numbered RALLY-; tickets numbered earlier stay RELLO- and are never rewritten.
  ticketNumber: z.string().regex(STORED_TICKET_NUMBER_RE),
  status: z.enum(["CREATED", "UPDATED"]),
  url: z.string().url(),
});
export type SupportSyncResponse = z.infer<typeof SupportSyncResponseSchema>;

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Format a NEW ticket's platform-global number from the canonical sequence.
 * Rello mints these; spokes never derive them. Don't rebuild an existing
 * ticket's number with this: an earlier ticket is stored as `RELLO-…`.
 */
export function formatTicketNumber(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error(`formatTicketNumber: sequence must be a positive integer (got ${sequence})`);
  }
  return `RALLY-${String(sequence).padStart(6, "0")}`;
}

/**
 * True when `ticketNumber` is a stored ticket number (`RELLO-NNNNNN` or `RALLY-NNNNNN`, six or more digits).
 * Anything that is not a string is false, never a throw.
 */
export function isStoredTicketNumber(ticketNumber: string): boolean {
  if (typeof ticketNumber !== "string") return false;
  return STORED_TICKET_NUMBER_RE.test(ticketNumber);
}

/**
 * The sequence integer of a stored ticket number (`RALLY-000010` → 10); null when it is not one, when the integer
 * is past `Number.MAX_SAFE_INTEGER`, or when the input is not a string. Never throws. Writes no brand name: the
 * customer-facing reference stays in Rello.
 */
export function ticketSequence(ticketNumber: string): number | null {
  if (typeof ticketNumber !== "string") return null;
  const match = STORED_TICKET_NUMBER_RE.exec(ticketNumber);
  if (!match) return null;
  const sequence = Number(match[2]);
  return Number.isSafeInteger(sequence) ? sequence : null;
}

/**
 * Idempotency key shape used as a composite unique constraint on
 * `SupportTicket(sourceApp, externalTicketId)` in Rello's Prisma schema.
 */
export interface SupportTicketIdempotencyKey {
  readonly sourceApp: string;
  readonly externalTicketId: string;
}
