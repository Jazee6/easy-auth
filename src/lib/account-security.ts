import * as v from "valibot";
import { m } from "@/paraglide/messages";

export const passwordConfirmationSchema = v.object({
  password: v.pipe(
    v.string(() => m.invalid_password_required()),
    v.nonEmpty(() => m.invalid_password_required()),
  ),
});

export const totpVerificationSchema = v.object({
  code: v.pipe(
    v.string(() => m.invalid_totp()),
    v.regex(/^\d{6}$/, () => m.invalid_totp()),
  ),
});

export function getTotpSecret(totpURI: string): string {
  try {
    return new URL(totpURI).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

export function backupCodesText(codes: string[]): string {
  return codes.join("\n");
}

export function accountSecurityErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  if ("code" in error) return String((error as { code: unknown }).code);
  if ("body" in error) return accountSecurityErrorCode((error as { body: unknown }).body);
  return "";
}

export function accountSecurityError(error: unknown, fallback: string): string {
  const code = accountSecurityErrorCode(error);

  if (code === "INVALID_PASSWORD" || code === "INVALID_EMAIL_OR_PASSWORD") {
    return m.error_current_password();
  }
  if (code === "SESSION_NOT_FRESH") {
    return m.error_not_fresh();
  }
  if (code === "INVALID_CODE") {
    return m.error_totp();
  }
  if (code === "TWO_FACTOR_ALREADY_ENABLED") {
    return m.error_two_factor_enabled();
  }
  if (code === "TWO_FACTOR_NOT_ENABLED") {
    return m.error_two_factor_disabled();
  }
  if (code === "ACCOUNT_SESSION_NOT_FOUND") {
    return m.error_session_gone();
  }
  if (code === "TOO_MANY_REQUESTS" || code === "RATE_LIMITED") {
    return m.error_rate_limited();
  }

  return fallback;
}

export function shouldRefreshTwoFactorStatusAfterClose(
  nextOpen: boolean,
  mutationSucceeded: boolean,
): boolean {
  return !nextOpen && mutationSucceeded;
}

export function hasSecurityCleanupWarning(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "securityCleanupRequired" in data &&
    (data as { securityCleanupRequired?: unknown }).securityCleanupRequired === true
  );
}
