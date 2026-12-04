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
import { z } from "zod";
export declare const TICKET_CATEGORIES: readonly ["ACCOUNT", "LEADS", "TECHNICAL", "BILLING", "FEATURE", "OTHER"];
export declare const TicketCategorySchema: z.ZodEnum<["ACCOUNT", "LEADS", "TECHNICAL", "BILLING", "FEATURE", "OTHER"]>;
export type TicketCategory = z.infer<typeof TicketCategorySchema>;
export declare const TICKET_PRIORITIES: readonly ["LOW", "NORMAL", "HIGH", "URGENT"];
export declare const TicketPrioritySchema: z.ZodEnum<["LOW", "NORMAL", "HIGH", "URGENT"]>;
export type TicketPriority = z.infer<typeof TicketPrioritySchema>;
export declare const TICKET_STATUSES: readonly ["OPEN", "IN_PROGRESS", "WAITING_ON_USER", "WAITING_ON_THIRD_PARTY", "RESOLVED", "CLOSED"];
export declare const TicketStatusSchema: z.ZodEnum<["OPEN", "IN_PROGRESS", "WAITING_ON_USER", "WAITING_ON_THIRD_PARTY", "RESOLVED", "CLOSED"]>;
export type TicketStatus = z.infer<typeof TicketStatusSchema>;
export declare const TicketAttachmentSchema: z.ZodObject<{
    url: z.ZodString;
    filename: z.ZodString;
    mimeType: z.ZodString;
    sizeBytes: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    url: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
}, {
    url: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
}>;
export type TicketAttachment = z.infer<typeof TicketAttachmentSchema>;
export declare const SupportSyncRequestSchema: z.ZodEffects<z.ZodObject<{
    sourceApp: z.ZodString;
    externalTicketId: z.ZodString;
    externalMessageId: z.ZodEffects<z.ZodString, string, string>;
    externalTicketUrl: z.ZodOptional<z.ZodString>;
    tenantId: z.ZodString;
    subject: z.ZodString;
    description: z.ZodString;
    category: z.ZodOptional<z.ZodEnum<["ACCOUNT", "LEADS", "TECHNICAL", "BILLING", "FEATURE", "OTHER"]>>;
    priority: z.ZodOptional<z.ZodEnum<["LOW", "NORMAL", "HIGH", "URGENT"]>>;
    leadId: z.ZodOptional<z.ZodString>;
    userId: z.ZodOptional<z.ZodString>;
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        url: z.ZodString;
        filename: z.ZodString;
        mimeType: z.ZodString;
        sizeBytes: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
    }, {
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
    }>, "many">>;
    metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    reporterEmail: z.ZodString;
    reporterName: z.ZodOptional<z.ZodString>;
    spokeEmailsReporter: z.ZodBoolean;
    createdAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    sourceApp: string;
    externalTicketId: string;
    externalMessageId: string;
    tenantId: string;
    subject: string;
    description: string;
    reporterEmail: string;
    spokeEmailsReporter: boolean;
    createdAt: string;
    externalTicketUrl?: string | undefined;
    category?: "ACCOUNT" | "LEADS" | "TECHNICAL" | "BILLING" | "FEATURE" | "OTHER" | undefined;
    priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT" | undefined;
    leadId?: string | undefined;
    userId?: string | undefined;
    attachments?: {
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
    }[] | undefined;
    metadata?: Record<string, unknown> | undefined;
    reporterName?: string | undefined;
}, {
    sourceApp: string;
    externalTicketId: string;
    externalMessageId: string;
    tenantId: string;
    subject: string;
    description: string;
    reporterEmail: string;
    spokeEmailsReporter: boolean;
    createdAt: string;
    externalTicketUrl?: string | undefined;
    category?: "ACCOUNT" | "LEADS" | "TECHNICAL" | "BILLING" | "FEATURE" | "OTHER" | undefined;
    priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT" | undefined;
    leadId?: string | undefined;
    userId?: string | undefined;
    attachments?: {
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
    }[] | undefined;
    metadata?: Record<string, unknown> | undefined;
    reporterName?: string | undefined;
}>, {
    sourceApp: string;
    externalTicketId: string;
    externalMessageId: string;
    tenantId: string;
    subject: string;
    description: string;
    reporterEmail: string;
    spokeEmailsReporter: boolean;
    createdAt: string;
    externalTicketUrl?: string | undefined;
    category?: "ACCOUNT" | "LEADS" | "TECHNICAL" | "BILLING" | "FEATURE" | "OTHER" | undefined;
    priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT" | undefined;
    leadId?: string | undefined;
    userId?: string | undefined;
    attachments?: {
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
    }[] | undefined;
    metadata?: Record<string, unknown> | undefined;
    reporterName?: string | undefined;
}, {
    sourceApp: string;
    externalTicketId: string;
    externalMessageId: string;
    tenantId: string;
    subject: string;
    description: string;
    reporterEmail: string;
    spokeEmailsReporter: boolean;
    createdAt: string;
    externalTicketUrl?: string | undefined;
    category?: "ACCOUNT" | "LEADS" | "TECHNICAL" | "BILLING" | "FEATURE" | "OTHER" | undefined;
    priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT" | undefined;
    leadId?: string | undefined;
    userId?: string | undefined;
    attachments?: {
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
    }[] | undefined;
    metadata?: Record<string, unknown> | undefined;
    reporterName?: string | undefined;
}>;
export type SupportSyncRequest = z.infer<typeof SupportSyncRequestSchema>;
export declare const SupportSyncMessageRequestSchema: z.ZodObject<{
    externalTicketId: z.ZodString;
    externalMessageId: z.ZodEffects<z.ZodString, string, string>;
    content: z.ZodString;
    fromEmail: z.ZodOptional<z.ZodString>;
    createdAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    externalTicketId: string;
    externalMessageId: string;
    createdAt: string;
    content: string;
    fromEmail?: string | undefined;
}, {
    externalTicketId: string;
    externalMessageId: string;
    createdAt: string;
    content: string;
    fromEmail?: string | undefined;
}>;
export type SupportSyncMessageRequest = z.infer<typeof SupportSyncMessageRequestSchema>;
/**
 * Every stored ticket number, either prefix: `^(RELLO|RALLY)-(\d{6,})$`. Group 1 is the prefix, group 2 the digits.
 * `SupportSyncResponseSchema.ticketNumber` and the helpers below share this one pattern. Same match set as Rello's
 * `STORED_TICKET_NUMBER_RE` (src/lib/support/ticket-ref.ts).
 *
 * Never add the `g` or `y` flag: a global RegExp keeps `lastIndex` between `.test()` calls and answers differently
 * the second time. Treat it as read-only.
 */
export declare const STORED_TICKET_NUMBER_RE: RegExp;
export declare const SupportSyncResponseSchema: z.ZodObject<{
    relloTicketId: z.ZodString;
    ticketNumber: z.ZodString;
    status: z.ZodEnum<["CREATED", "UPDATED"]>;
    url: z.ZodString;
}, "strip", z.ZodTypeAny, {
    status: "CREATED" | "UPDATED";
    url: string;
    relloTicketId: string;
    ticketNumber: string;
}, {
    status: "CREATED" | "UPDATED";
    url: string;
    relloTicketId: string;
    ticketNumber: string;
}>;
export type SupportSyncResponse = z.infer<typeof SupportSyncResponseSchema>;
/**
 * Format a NEW ticket's platform-global number from the canonical sequence.
 * Rello mints these; spokes never derive them. Don't rebuild an existing
 * ticket's number with this: an earlier ticket is stored as `RELLO-…`.
 */
export declare function formatTicketNumber(sequence: number): string;
/**
 * True when `ticketNumber` is a stored ticket number (`RELLO-NNNNNN` or `RALLY-NNNNNN`, six or more digits).
 * Anything that is not a string is false, never a throw.
 */
export declare function isStoredTicketNumber(ticketNumber: string): boolean;
/**
 * The sequence integer of a stored ticket number (`RALLY-000010` → 10); null when it is not one, when the integer
 * is past `Number.MAX_SAFE_INTEGER`, or when the input is not a string. Never throws. Writes no brand name: the
 * customer-facing reference stays in Rello.
 */
export declare function ticketSequence(ticketNumber: string): number | null;
/**
 * Idempotency key shape used as a composite unique constraint on
 * `SupportTicket(sourceApp, externalTicketId)` in Rello's Prisma schema.
 */
export interface SupportTicketIdempotencyKey {
    readonly sourceApp: string;
    readonly externalTicketId: string;
}
//# sourceMappingURL=index.d.ts.map