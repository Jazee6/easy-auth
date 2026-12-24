import * as v from "valibot";

export const PASSKEY_SESSION_FRESH_AGE_MS = 5 * 60 * 1000;

export const passkeyNameSchema = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(64, "Passkey name must be at most 64 characters"),
);

export const renamePasskeySchema = v.pipe(
  v.string("Name is required"),
  v.trim(),
  v.nonEmpty("Name is required"),
  v.maxLength(64, "Passkey name must be at most 64 characters"),
);

export interface PasskeyRpConfig {
  rpID: string;
  origin: string;
  rpName: string;
}

export function derivePasskeyRpConfig(betterAuthUrl?: string): PasskeyRpConfig {
  if (!betterAuthUrl) {
    return {
      rpID: "localhost",
      origin: "http://localhost:3000",
      rpName: "Easy Auth",
    };
  }

  let url: URL;
  try {
    url = new URL(betterAuthUrl);
  } catch {
    throw new Error(`Invalid BETTER_AUTH_URL: "${betterAuthUrl}"`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Invalid BETTER_AUTH_URL protocol: "${betterAuthUrl}"`);
  }

  if (!url.hostname) {
    throw new Error(`Invalid BETTER_AUTH_URL hostname: "${betterAuthUrl}"`);
  }

  return {
    rpID: url.hostname,
    origin: url.origin,
    rpName: "Easy Auth",
  };
}

// The browser reports a dismissed or timed-out prompt as NotAllowedError, which
// SimpleWebAuthn passes through. Better Auth's client keeps only its code, not the cause.
const cancellationCodes = new Set([
  "AUTH_CANCELLED",
  "REGISTRATION_CANCELLED",
  "ERROR_CEREMONY_ABORTED",
  "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
]);

export function isPasskeyCancellation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, name } = error as { code?: unknown; name?: unknown };
  if (typeof code === "string") return cancellationCodes.has(code);
  return name === "NotAllowedError" || name === "AbortError";
}

export function translatePasskeyError(error: unknown): string {
  if (!error) return "Passkey operation failed. Please try again.";

  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message: unknown }).message)
      : typeof error === "string"
        ? error
        : "";

  if (code === "SESSION_NOT_FRESH" || code === "SESSION_REQUIRED" || message.includes("fresh")) {
    return "Recent sign-in required. Please sign in again to continue.";
  }

  if (
    code === "CANNOT_DELETE_LAST_METHOD" ||
    code === "FAILED_TO_UNLINK_LAST_ACCOUNT" ||
    message.includes("final sign-in method")
  ) {
    return "You cannot remove your final sign-in method.";
  }

  if (code === "USER_VERIFICATION_REQUIRED") {
    return "Device verification (PIN or biometrics) is required.";
  }

  if (code === "ACCOUNT_BANNED") {
    return "This account has been banned.";
  }

  if (code === "EMAIL_NOT_VERIFIED") {
    return "Please verify your email address to continue.";
  }

  if (code === "PREVIOUSLY_REGISTERED" || code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
    return "This passkey has already been registered.";
  }

  if (code === "PASSKEY_NOT_FOUND") {
    return "Passkey not found.";
  }

  return message || "Passkey operation failed. Please try again.";
}

export type SafeReturnDestination =
  "/sign-in-methods" | "/sign-in-methods?resume=add-passkey" | "/profile";

export function sanitizeReturnDestination(returnTo?: string | null): SafeReturnDestination {
  if (returnTo === "/sign-in-methods" || returnTo === "/sign-in-methods?resume=add-passkey") {
    return returnTo;
  }
  return "/profile";
}
