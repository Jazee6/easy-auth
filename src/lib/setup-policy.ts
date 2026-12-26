import * as v from "valibot";

import { emailSchema, normalizeEmail, passwordSchema, profileNameSchema } from "./auth-policy";
import { m } from "@/paraglide/messages";

export const SETUP_ERROR_CODES = {
  unavailable: "SETUP_UNAVAILABLE",
  invalidToken: "INVALID_SETUP_TOKEN",
  emailTaken: "SETUP_EMAIL_TAKEN",
} as const;

export const setupAdministratorSchema = v.object({
  token: v.pipe(
    v.string(() => m.invalid_setup_token_required()),
    v.trim(),
    v.nonEmpty(() => m.invalid_setup_token_required()),
  ),
  name: profileNameSchema,
  email: v.pipe(emailSchema, v.transform(normalizeEmail)),
  password: passwordSchema,
});

export function translateSetupError(error: unknown): string {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  if (code === SETUP_ERROR_CODES.invalidToken) return m.error_setup_token();
  if (code === SETUP_ERROR_CODES.emailTaken) {
    return m.error_setup_email_taken();
  }
  if (code === SETUP_ERROR_CODES.unavailable) {
    return m.error_setup_unavailable();
  }
  if (status === 429) return m.error_rate_limited();
  return m.error_setup();
}
