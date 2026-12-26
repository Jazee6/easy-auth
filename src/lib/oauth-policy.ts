import { isPublicRoutableHost } from "@better-auth/core/utils/host";
import * as v from "valibot";

import { getErrorMatchText } from "./error-text";
import { m } from "@/paraglide/messages";

export { hasAdministratorRole } from "./admin-policy";

export const supportedScopes = ["openid", "profile", "email", "offline_access"] as const;

const scopeLabels: Record<string, () => string> = {
  openid: m.consent_scope_openid,
  profile: m.consent_scope_profile,
  email: m.consent_scope_email,
  offline_access: m.consent_scope_offline,
} satisfies Record<(typeof supportedScopes)[number], () => string>;

/** Says in plain words what a scope allows; an unknown scope keeps its name. */
export function getScopeLabel(scope: string): string {
  return scopeLabels[scope]?.() ?? scope;
}

const clientPresetLabels = {
  "web-confidential": m.client_preset_web,
  "web-public": m.client_preset_spa,
  "native-public": m.client_preset_native,
} as const;

export type ClientPreset = keyof typeof clientPresetLabels;

/** The registration choice that a client's type and authentication capability came from. */
export function getClientPreset(applicationType: unknown, isPublic: boolean): ClientPreset {
  if (applicationType === "native") return "native-public";
  return isPublic ? "web-public" : "web-confidential";
}

export function getClientPresetLabel(preset: ClientPreset): string {
  return clientPresetLabels[preset]();
}

export const clientNameSchema = v.pipe(
  v.string(() => m.client_name_required()),
  v.trim(),
  v.nonEmpty(() => m.client_name_required()),
);

const applicationTypeSchema = v.picklist(["web", "native"]);
const authenticationSchema = v.picklist(["confidential", "public"]);

function isAbsoluteUri(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

export const redirectUriItemSchema = v.pipe(
  v.string(() => m.client_uri_required()),
  v.trim(),
  v.nonEmpty(() => m.client_uri_required()),
  // An empty value already has its own message.
  v.check(
    (value) => value === "" || isAbsoluteUri(value),
    () => m.client_uri_absolute(),
  ),
);

export const redirectUriListSchema = v.pipe(
  v.array(redirectUriItemSchema),
  v.minLength(1, () => m.client_uri_one()),
);

/** Post-logout redirect URIs are optional and follow the same rules as redirect URIs. */
export const postLogoutRedirectUriListSchema = v.array(redirectUriItemSchema);

const signOutNotificationUrlErrors = {
  absolute: m.client_error_notification_absolute,
  https: m.client_error_notification_https,
  credentials: m.client_error_notification_credentials,
  fragment: m.client_error_notification_fragment,
  host: m.client_error_notification_host,
  native: m.client_error_notification_native,
} as const;

/** Mirrors the provider's own registration checks, which client updates do not go through. */
export function validateSignOutNotificationUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return signOutNotificationUrlErrors.absolute();
  }
  if (url.protocol !== "https:") return signOutNotificationUrlErrors.https();
  if (url.username || url.password) return signOutNotificationUrlErrors.credentials();
  if (value.includes("#")) return signOutNotificationUrlErrors.fragment();
  if (!isPublicRoutableHost(url.hostname)) return signOutNotificationUrlErrors.host();
  return null;
}

/** Optional: an empty value means the application gets no sign-out notifications. */
export const signOutNotificationUrlSchema = v.pipe(
  v.string(),
  v.trim(),
  v.rawCheck(({ dataset, addIssue }) => {
    if (!dataset.typed || !dataset.value) return;
    const message = validateSignOutNotificationUrl(dataset.value);
    if (message) addIssue({ message });
  }),
);

function canReceiveSignOutNotifications(input: {
  applicationType: "web" | "native";
  signOutNotificationUrl: string;
}): boolean {
  return input.applicationType === "web" || !input.signOutNotificationUrl;
}

export const clientRegistrationSchema = v.pipe(
  v.object({
    name: clientNameSchema,
    applicationType: applicationTypeSchema,
    authentication: authenticationSchema,
    redirectUris: redirectUriListSchema,
    postLogoutRedirectUris: postLogoutRedirectUriListSchema,
    signOutNotificationUrl: signOutNotificationUrlSchema,
  }),
  v.check(
    (input) => !(input.applicationType === "native" && input.authentication === "confidential"),
    () => m.client_error_public(),
  ),
  v.check(
    (input) => canReceiveSignOutNotifications(input),
    () => m.client_error_notification_native(),
  ),
);

export const clientUpdateSchema = v.pipe(
  v.object({
    clientId: v.pipe(v.string(), v.trim(), v.nonEmpty("Client ID is required")),
    name: clientNameSchema,
    applicationType: applicationTypeSchema,
    authentication: authenticationSchema,
    redirectUris: redirectUriListSchema,
    postLogoutRedirectUris: postLogoutRedirectUriListSchema,
    signOutNotificationUrl: signOutNotificationUrlSchema,
  }),
  v.check(
    (input) => canReceiveSignOutNotifications(input),
    () => m.client_error_notification_native(),
  ),
);

export type ClientRegistrationInput = v.InferOutput<typeof clientRegistrationSchema>;
export type ClientUpdateInput = v.InferOutput<typeof clientUpdateSchema>;

export interface PendingOAuthContinuation {
  selected?: boolean;
  created?: boolean;
  postLogin?: boolean;
}

export function getOAuthContinuationPayload(
  options?: PendingOAuthContinuation,
): PendingOAuthContinuation {
  return options ?? { postLogin: true };
}

export function getPendingOAuthVerificationUrl(
  search: string,
  { email, codeSent = false }: { email: string; codeSent?: boolean },
): string | null {
  const query = new URLSearchParams(search);
  if (!query.has("sig") || !query.has("client_id")) return null;
  query.set("email", email.trim().toLowerCase());
  if (codeSent) query.set("codeSent", "true");
  return `/verify-email?${query.toString()}`;
}

const directOAuthManagementPaths = new Set([
  "/oauth2/create-client",
  "/oauth2/update-client",
  "/oauth2/client/rotate-secret",
  // Self-service key rotation for private_key_jwt clients, which Easy Auth never registers.
  "/oauth2/client/rotate-keys",
  "/oauth2/delete-client",
  "/oauth2/delete-consent",
  "/oauth2/update-consent",
]);

export function isDirectOAuthManagementPath(path: string | undefined): boolean {
  return directOAuthManagementPaths.has(path ?? "");
}

function normalizedHostname(hostname: string): string {
  const normalized = hostname.toLowerCase();
  return normalized.startsWith("[") && normalized.endsWith("]")
    ? normalized.slice(1, -1)
    : normalized;
}

function isLoopbackHostname(hostname: string): boolean {
  const normalized = normalizedHostname(hostname);
  if (normalized === "::1" || /^localhost\.*$/.test(normalized)) return true;
  const octets = normalized.split(".");
  return octets.length === 4 && octets[0] === "127";
}

function isExactNativeLoopbackHostname(hostname: string): boolean {
  const normalized = normalizedHostname(hostname);
  return normalized === "localhost" || normalized === "::1" || normalized === "127.0.0.1";
}

const reverseDomainPrivateUseScheme =
  /^[a-z](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function isReverseDomainPrivateUseRedirectUri(url: URL): boolean {
  const scheme = url.protocol.slice(0, -1);
  const schemeSpecificPart = url.href.slice(url.protocol.length);
  return (
    url.host.length === 0 &&
    schemeSpecificPart.startsWith("/") &&
    !schemeSpecificPart.startsWith("//") &&
    reverseDomainPrivateUseScheme.test(scheme)
  );
}

export function validateOAuthRedirectUris(
  redirectUris: string[],
  applicationType: "web" | "native",
): string | null {
  if (redirectUris.length === 0) return "At least one redirect URI is required.";

  for (const redirectUri of redirectUris) {
    let url: URL;
    try {
      url = new URL(redirectUri);
    } catch {
      return "Redirect URIs must be absolute URIs.";
    }

    if (redirectUri.includes("#") || url.username || url.password) {
      return "Redirect URIs cannot contain credentials or fragments.";
    }

    const loopback = isLoopbackHostname(url.hostname);
    if (applicationType === "web") {
      if (url.protocol !== "https:" || loopback) {
        return "Web clients require HTTPS redirect URIs on non-loopback hosts.";
      }
      continue;
    }

    if (url.protocol === "https:") {
      if (loopback) return "Native HTTPS redirects cannot use loopback hosts.";
      continue;
    }

    if (url.protocol === "http:") {
      if (!isExactNativeLoopbackHostname(url.hostname)) {
        return "Native HTTP redirects must use an exact loopback host.";
      }
      continue;
    }

    if (!isReverseDomainPrivateUseRedirectUri(url)) {
      return "Native private-use redirect schemes must be authority-free reverse-domain names.";
    }
  }

  return null;
}

const POST_LOGOUT_ERROR_PREFIX = "Post-logout redirect URIs: ";

/**
 * Validates optional post-logout redirect URIs with the redirect URI rules for
 * the application type; errors carry a prefix so they can be told apart.
 */
export function validateOAuthPostLogoutRedirectUris(
  postLogoutRedirectUris: string[],
  applicationType: "web" | "native",
): string | null {
  if (postLogoutRedirectUris.length === 0) return null;
  const error = validateOAuthRedirectUris(postLogoutRedirectUris, applicationType);
  return error && `${POST_LOGOUT_ERROR_PREFIX}${error}`;
}

const oauthManagementActionErrors = {
  status: m.client_status_failed,
  rotate: m.client_rotate_failed,
  delete: m.client_delete_failed,
  access: m.client_access_failed,
} as const;

export function getOAuthManagementActionError(
  action: keyof typeof oauthManagementActionErrors,
  _error: unknown,
): string {
  return oauthManagementActionErrors[action]();
}

// Matches the Native messages of validateOAuthRedirectUris.
const nativeRedirectError = /native (?:clients|https redirects|http redirects|private-use)/;

export function translateOAuthManagementError(error: unknown): string {
  const text = getErrorMatchText(error);
  const notificationError = Object.values(signOutNotificationUrlErrors)
    .map((message) => message())
    .find((message) => text.includes(message.toLowerCase()));
  if (notificationError) return notificationError;
  if (text.includes(POST_LOGOUT_ERROR_PREFIX.toLowerCase()) || text.includes("post_logout")) {
    if (text.includes("web clients require https")) {
      return m.client_error_logout_web();
    }
    if (nativeRedirectError.test(text)) {
      return m.client_error_logout_native();
    }
    return m.client_error_logout();
  }
  if (text.includes("web clients require https")) {
    return m.client_error_redirect_web();
  }
  if (nativeRedirectError.test(text)) {
    return m.client_error_redirect_native();
  }
  if (text.includes("redirect") || text.includes("invalid_redirect_uri")) {
    return m.client_error_redirect();
  }
  if (text.includes(m.client_error_public().toLowerCase())) return m.client_error_public();
  if (text.includes("application type cannot be changed")) {
    return m.client_error_type();
  }
  if (text.includes("authentication capability cannot be changed")) {
    return m.client_error_type();
  }
  return m.client_error_unknown();
}

export function normalizeOAuthRedirectUris(redirectUris: string[]): string[] {
  return [...new Set(redirectUris.map((uri) => uri.trim()).filter(Boolean))];
}

/**
 * Reads a string-array column that may hold either an array or a JSON-encoded
 * string. Better Auth stringifies `string[]` fields on SQLite before drizzle's
 * json mode stringifies them again, so rows written through Better Auth surface
 * as a JSON string after drizzle's own parse; rows written by our raw D1
 * statements come through as arrays.
 */
export function parseStoredStringArray(value: unknown): string[] {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  return Array.isArray(parsed)
    ? parsed.filter((item): item is string => typeof item === "string")
    : [];
}

export function oauthClientCreatePayload(input: ClientRegistrationInput) {
  const postLogoutRedirectUris = normalizeOAuthRedirectUris(input.postLogoutRedirectUris);
  return {
    client_name: input.name.trim(),
    application_type: input.applicationType,
    redirect_uris: normalizeOAuthRedirectUris(input.redirectUris),
    // Better Auth rejects an empty list, so omit it when no URI is registered.
    ...(postLogoutRedirectUris.length > 0
      ? { post_logout_redirect_uris: postLogoutRedirectUris }
      : {}),
    ...(input.signOutNotificationUrl
      ? { backchannel_logout_uri: input.signOutNotificationUrl }
      : {}),
    token_endpoint_auth_method:
      input.authentication === "confidential" ? "client_secret_basic" : "none",
    grant_types: ["authorization_code", "refresh_token"] as const,
    response_types: ["code"] as const,
    scope: supportedScopes.join(" "),
    require_pkce: true,
    client_secret_expires_at: 0,
    client_credentials_scopes: [] as string[],
    skip_consent: false,
    // Every trusted application may start OIDC RP-Initiated Logout.
    enable_end_session: true,
    subject_type: "public" as const,
  };
}

const sensitiveKey = /(secret|token|authorization.?code|credential|response)/i;

export function redactAuditSummary(summary: Record<string, unknown>): string {
  const safe = Object.fromEntries(
    Object.entries(summary).flatMap(([key, value]) => {
      if (sensitiveKey.test(key)) return [];
      if (Array.isArray(value)) {
        return [
          [key, value.filter((item) => typeof item === "string" && !sensitiveKey.test(item))],
        ];
      }
      return [[key, value]];
    }),
  );
  return JSON.stringify(safe);
}

/**
 * Field names such as `clientSecret` match the redaction pattern themselves, so
 * the rotation summary records the event without naming the secret field.
 */
export function getSecretRotationAuditSummary(): string {
  return redactAuditSummary({ rotated: true });
}
