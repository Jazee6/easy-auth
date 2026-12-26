import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

import { htmlLang } from "./interface-language";
import { getClientPreset, getClientPresetLabel } from "./oauth-policy";

export type OAuthClientAuditAction =
  | "create"
  | "update"
  | "disable"
  | "enable"
  | "rotate-secret"
  | "set-access-mode"
  | "add-access"
  | "remove-access"
  | "delete";

export interface OAuthClientActivityRecord {
  id: string;
  clientId: string;
  clientName: string;
  action: OAuthClientAuditAction | string;
  summary: string;
  createdAt: Date | number | string;
}

export const MANAGEMENT_ACTIVITY_PAGE_SIZE = 20;

export interface OAuthClientActivityListResult {
  activity: OAuthClientActivityRecord[];
  page: number;
  totalPages: number;
}

export type OAuthClientActivityIcon =
  | "registered"
  | "updated"
  | "disabled"
  | "enabled"
  | "rotated"
  | "access-mode"
  | "access-added"
  | "access-removed"
  | "deleted";

export interface OAuthClientActivityEvent {
  title: string;
  summary: string;
  icon: OAuthClientActivityIcon;
}

function parseSummary(summary: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(summary);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const changedFieldLabels: Record<string, () => string> = {
  name: m.client_field_name,
  redirectUris: m.client_field_redirect,
  postLogoutRedirectUris: m.client_field_logout,
  signOutNotificationUrl: m.client_field_notification,
};

function formatChangedFields(summary: string): string {
  const parsed = parseSummary(summary);
  const changed = Array.isArray(parsed.changed)
    ? parsed.changed.filter((value): value is string => typeof value === "string")
    : [];
  const labels = changed.flatMap((field) => changedFieldLabels[field]?.() ?? []);
  if (labels.length === 0) return m.client_activity_updated_plain();
  return m.client_activity_changed({
    fields: new Intl.ListFormat(htmlLang[getLocale()], { type: "conjunction" }).format(labels),
  });
}

function formatRegistration(summary: string): string {
  const parsed = parseSummary(summary);
  const applicationType = parsed.applicationType;
  const authentication = parsed.authentication;
  if (typeof applicationType !== "string" || typeof authentication !== "string") {
    return m.client_activity_registered_plain();
  }
  const preset = getClientPreset(applicationType, authentication === "public");
  return m.client_activity_registered_as({ type: getClientPresetLabel(preset) });
}

function formatAccessListChange(summary: string): string {
  const { accountId } = parseSummary(summary);
  return typeof accountId === "string"
    ? m.client_activity_access_account({ id: accountId })
    : m.client_activity_access_plain();
}

export function formatOAuthClientActivityEvent(
  record: Pick<OAuthClientActivityRecord, "action" | "summary">,
): OAuthClientActivityEvent {
  switch (record.action) {
    case "create":
      return {
        title: m.client_activity_registered(),
        summary: formatRegistration(record.summary),
        icon: "registered",
      };
    case "update":
      return {
        title: m.client_activity_updated(),
        summary: formatChangedFields(record.summary),
        icon: "updated",
      };
    case "disable":
      return {
        title: m.client_activity_disabled(),
        summary: m.client_activity_disabled_summary(),
        icon: "disabled",
      };
    case "enable":
      return {
        title: m.client_activity_enabled(),
        summary: m.client_activity_enabled_summary(),
        icon: "enabled",
      };
    case "rotate-secret":
      return {
        title: m.client_activity_rotated(),
        summary: m.client_activity_rotated_summary(),
        icon: "rotated",
      };
    case "set-access-mode": {
      const isRestricted = parseSummary(record.summary).accessMode === "restricted";
      return {
        title: isRestricted ? m.client_activity_restricted() : m.client_activity_opened(),
        summary: isRestricted
          ? m.client_activity_restricted_summary()
          : m.client_activity_opened_summary(),
        icon: "access-mode",
      };
    }
    case "add-access":
      return {
        title: m.client_activity_access_added(),
        summary: formatAccessListChange(record.summary),
        icon: "access-added",
      };
    case "remove-access":
      return {
        title: m.client_activity_access_removed(),
        summary: formatAccessListChange(record.summary),
        icon: "access-removed",
      };
    case "delete":
      return {
        title: m.client_activity_deleted(),
        summary: m.client_activity_deleted_summary(),
        icon: "deleted",
      };
    default:
      return {
        title: m.client_activity_unknown(),
        summary: m.client_activity_unknown_summary(),
        icon: "updated",
      };
  }
}

const relativeTimeUnits = [
  ["year", 31_536_000_000],
  ["month", 2_592_000_000],
  ["week", 604_800_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
  ["second", 1_000],
] as const;

function toTimestamp(value: Date | number | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

export function formatRelativeTime(value: Date | number | string, now = Date.now()): string {
  const difference = toTimestamp(value) - now;
  if (!Number.isFinite(difference) || Math.abs(difference) < 1_000) return m.time_just_now();

  const [unit, milliseconds] = relativeTimeUnits.find(
    ([, size]) => Math.abs(difference) >= size,
  ) ?? ["second", 1_000];
  const amount = Math.round(difference / milliseconds);
  return new Intl.RelativeTimeFormat(htmlLang[getLocale()], { numeric: "always" }).format(
    amount,
    unit as Intl.RelativeTimeFormatUnit,
  );
}

export function formatAbsoluteTime(value: Date | number | string): string {
  return new Intl.DateTimeFormat(htmlLang[getLocale()], {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(toTimestamp(value)));
}
