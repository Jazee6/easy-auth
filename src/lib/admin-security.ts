import * as v from "valibot";

import { m } from "@/paraglide/messages";

import { getErrorMatchText } from "./error-text";
import { normalizePageNumber } from "./pagination";
import { escapeLikePattern } from "./sql";

export const BAN_REASON_PRESETS = [
  "Suspicious activity",
  "Compromised account",
  "Policy violation",
  "Abuse",
] as const;

export const BAN_DURATIONS = [
  "one-hour",
  "24-hours",
  "seven-days",
  "30-days",
  "permanent",
] as const;

export type BanDuration = (typeof BAN_DURATIONS)[number];

/** Whether a stored Ban still blocks the Account at `now`. */
export function isBanEffective(
  row: { banned: number | null; ban_expires: number | null },
  now: number,
): boolean {
  return row.banned === 1 && (row.ban_expires === null || row.ban_expires > now);
}

export const banReasonSchema = v.pipe(
  v.string(),
  v.trim(),
  v.nonEmpty(() => m.ban_reason_required()),
  v.maxLength(500, () => m.ban_reason_too_long()),
);

export const banAccountInputSchema = v.object({
  accountId: v.pipe(v.string(), v.trim(), v.nonEmpty("Account ID is required")),
  reason: banReasonSchema,
  duration: v.picklist(BAN_DURATIONS, () => m.ban_duration_invalid()),
});

export type BanAccountInput = v.InferOutput<typeof banAccountInputSchema>;

const durationSeconds: Record<Exclude<BanDuration, "permanent">, number> = {
  "one-hour": 60 * 60,
  "24-hours": 24 * 60 * 60,
  "seven-days": 7 * 24 * 60 * 60,
  "30-days": 30 * 24 * 60 * 60,
};

export function getBanDurationSeconds(duration: BanDuration): number | undefined {
  return duration === "permanent" ? undefined : durationSeconds[duration];
}

export function getBanDurationFromSeconds(value: unknown): BanDuration | null {
  if (value === undefined) return "permanent";
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return (
    (Object.entries(durationSeconds).find(([, seconds]) => seconds === value)?.[0] as
      BanDuration | undefined) ?? null
  );
}

const banDurationLabels: Record<BanDuration, () => string> = {
  "one-hour": m.ban_duration_hour,
  "24-hours": m.ban_duration_day,
  "seven-days": m.ban_duration_week,
  "30-days": m.ban_duration_month,
  permanent: m.ban_duration_permanent,
};

export function formatBanDuration(duration: BanDuration): string {
  return banDurationLabels[duration]();
}

const banReasonLabels: Record<string, () => string> = {
  "Suspicious activity": m.ban_reason_suspicious,
  "Compromised account": m.ban_reason_compromised,
  "Policy violation": m.ban_reason_policy,
  Abuse: m.ban_reason_abuse,
} satisfies Record<(typeof BAN_REASON_PRESETS)[number], () => string>;

/** Preset reasons are stored in English and translated here; a custom reason stays as written. */
export function formatBanReason(reason: string): string {
  return banReasonLabels[reason]?.() ?? reason;
}

export interface BanSecurityActivityDetails {
  reason: string;
  duration: BanDuration;
  expiresAt: number | null;
}

export interface SecurityActivityDetails {
  reason?: string;
  duration?: BanDuration;
  expiresAt?: number | null;
  sessionId?: string;
  scope?: "all";
}

export const SECURITY_ACTIVITY_ACTIONS = [
  "ban",
  "unban",
  "revoke-session",
  "revoke-all-sessions",
] as const;

export type SecurityActivityAction = (typeof SECURITY_ACTIVITY_ACTIONS)[number];

const securityActivityActionLabels: Record<SecurityActivityAction, () => string> = {
  ban: m.security_action_ban,
  unban: m.security_action_unban,
  "revoke-session": m.security_action_session,
  "revoke-all-sessions": m.security_action_sessions,
};

export function formatSecurityActivityAction(action: SecurityActivityAction): string {
  return securityActivityActionLabels[action]();
}

export interface SecurityActivityItem {
  activityId: string;
  actorAccountId: string;
  actorName: string;
  actorEmail: string;
  targetAccountId: string;
  targetName: string;
  targetEmail: string;
  action: SecurityActivityAction;
  details: SecurityActivityDetails;
  createdAt: number;
}

export const SECURITY_ACTIVITY_PAGE_SIZE = 20;

export interface SecurityActivitySearch {
  q: string;
  action?: SecurityActivityAction;
  /** Inclusive lower bound in epoch milliseconds, picked in the viewer's time zone. */
  start?: number;
  /** Exclusive upper bound in epoch milliseconds. */
  end?: number;
  page: number;
}

export interface SecurityActivityListResult {
  activity: SecurityActivityItem[];
  total: number;
  page: number;
  pageSize: typeof SECURITY_ACTIVITY_PAGE_SIZE;
  totalPages: number;
}

interface SecurityActivityRow {
  activity_id: string;
  actor_account_id: string;
  actor_name: string;
  actor_email: string;
  target_account_id: string;
  target_name: string;
  target_email: string;
  action: SecurityActivityItem["action"];
  details: string;
  created_at: number;
}

function parseDetails(value: string): SecurityActivityDetails {
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (typeof parsed !== "object" || parsed === null) return {};
    const duration = BAN_DURATIONS.find((candidate) => candidate === parsed.duration);
    return {
      ...(typeof parsed.reason === "string" ? { reason: parsed.reason } : {}),
      ...(duration ? { duration } : {}),
      ...(typeof parsed.expiresAt === "number" || parsed.expiresAt === null
        ? { expiresAt: parsed.expiresAt }
        : {}),
      ...(typeof parsed.sessionId === "string" ? { sessionId: parsed.sessionId } : {}),
      ...(parsed.scope === "all" ? { scope: "all" as const } : {}),
    };
  } catch {
    return {};
  }
}

function projectSecurityActivity(row: SecurityActivityRow): SecurityActivityItem {
  return {
    activityId: row.activity_id,
    actorAccountId: row.actor_account_id,
    actorName: row.actor_name,
    actorEmail: row.actor_email,
    targetAccountId: row.target_account_id,
    targetName: row.target_name,
    targetEmail: row.target_email,
    action: row.action,
    details: parseDetails(row.details),
    createdAt: row.created_at,
  };
}

const securityActivityColumns = `id AS activity_id,
  actor_user_id AS actor_account_id,
  actor_name,
  actor_email,
  target_user_id AS target_account_id,
  target_name,
  target_email,
  action,
  details,
  created_at`;

// Invalid bounds fall back to "no filter", like every other Security activity search parameter.
function validTimestamp(value: unknown): number | undefined {
  // Date only represents timestamps within ±8.64e15 ms.
  return Number.isSafeInteger(value) && Math.abs(value as number) <= 8.64e15
    ? (value as number)
    : undefined;
}

export function normalizeSecurityActivitySearch(
  input: Record<string, unknown>,
): SecurityActivitySearch {
  const action = SECURITY_ACTIVITY_ACTIONS.find((value) => value === input.action);
  let start = validTimestamp(input.start);
  let end = validTimestamp(input.end);
  if (start !== undefined && end !== undefined && start > end) [start, end] = [end, start];
  const page = normalizePageNumber(input.page);

  return {
    q: typeof input.q === "string" ? input.q.trim() : "",
    ...(action ? { action } : {}),
    ...(start === undefined ? {} : { start }),
    ...(end === undefined ? {} : { end }),
    page,
  };
}

export async function listGlobalSecurityActivity(
  database: D1Database,
  search: SecurityActivitySearch,
): Promise<SecurityActivityListResult> {
  const conditions: string[] = [];
  const bindings: unknown[] = [];

  if (search.action) {
    conditions.push("action = ?");
    bindings.push(search.action);
  }
  if (search.q) {
    const term = `%${escapeLikePattern(search.q.toLowerCase())}%`;
    conditions.push(`(lower(actor_name) LIKE ? ESCAPE '\\'
      OR lower(actor_email) LIKE ? ESCAPE '\\'
      OR lower(target_name) LIKE ? ESCAPE '\\'
      OR lower(target_email) LIKE ? ESCAPE '\\')`);
    bindings.push(term, term, term, term);
  }
  if (search.start !== undefined) {
    conditions.push("created_at >= ?");
    bindings.push(search.start);
  }
  if (search.end !== undefined) {
    conditions.push("created_at < ?");
    bindings.push(search.end);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const count = await database
    .prepare(`SELECT count(*) AS total FROM security_activity ${where}`)
    .bind(...bindings)
    .first<number>("total");
  const total = count ?? 0;
  const totalPages = Math.ceil(total / SECURITY_ACTIVITY_PAGE_SIZE);
  const page = Math.min(search.page, Math.max(totalPages, 1));
  const rows = await database
    .prepare(
      `SELECT ${securityActivityColumns}
      FROM security_activity
      ${where}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?`,
    )
    .bind(...bindings, SECURITY_ACTIVITY_PAGE_SIZE, (page - 1) * SECURITY_ACTIVITY_PAGE_SIZE)
    .all<SecurityActivityRow>();

  return {
    activity: rows.results.map(projectSecurityActivity),
    total,
    page,
    pageSize: SECURITY_ACTIVITY_PAGE_SIZE,
    totalPages,
  };
}

export async function listRecentSecurityActivity(
  database: D1Database,
  limit: number,
): Promise<SecurityActivityItem[]> {
  const rows = await database
    .prepare(
      `SELECT ${securityActivityColumns}
      FROM security_activity
      ORDER BY created_at DESC, id DESC
      LIMIT ?`,
    )
    .bind(limit)
    .all<SecurityActivityRow>();

  return rows.results.map(projectSecurityActivity);
}

export async function listAccountSecurityActivity(
  database: D1Database,
  targetAccountId: string,
  limit = SECURITY_ACTIVITY_PAGE_SIZE,
): Promise<SecurityActivityItem[]> {
  const rows = await database
    .prepare(
      `SELECT ${securityActivityColumns}
      FROM security_activity
      WHERE target_user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?`,
    )
    .bind(targetAccountId, limit)
    .all<SecurityActivityRow>();

  return rows.results.map(projectSecurityActivity);
}

export function translateUnbanAccountError(error: unknown): string {
  const text = getErrorMatchText(error);
  if (text.includes("security_cleanup_incomplete")) {
    return m.unban_failed_cleanup();
  }
  if (text.includes("security_action_invalid_state")) {
    return m.unban_failed_state();
  }
  if (text.includes("administrator_target_prohibited")) {
    return m.account_admin_note();
  }
  return m.unban_failed();
}

export function translateBanAccountError(error: unknown): string {
  const text = getErrorMatchText(error);
  if (text.includes("security_action_invalid_state")) {
    return m.ban_failed_state();
  }
  if (text.includes("security_cleanup_failed")) {
    return m.ban_failed_cleanup();
  }
  if (text.includes("administrator_target_prohibited")) {
    return m.account_admin_note();
  }
  if (text.includes("security_action_invalid_input")) {
    return m.ban_failed_input();
  }
  return m.ban_failed();
}
