import * as v from "valibot";

import { emailSchema, normalizeEmail, passwordSchema, profileNameSchema } from "./auth-policy";

export const SETUP_ERROR_CODES = {
  unavailable: "SETUP_UNAVAILABLE",
  invalidToken: "INVALID_SETUP_TOKEN",
  emailTaken: "SETUP_EMAIL_TAKEN",
} as const;

export const setupAdministratorSchema = v.object({
  token: v.pipe(
    v.string("Setup token is required"),
    v.trim(),
    v.nonEmpty("Setup token is required"),
  ),
  name: profileNameSchema,
  email: v.pipe(emailSchema, v.transform(normalizeEmail)),
  password: passwordSchema,
});

export function translateSetupError(error: unknown): string {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  if (code === SETUP_ERROR_CODES.invalidToken) return "The setup token is incorrect.";
  if (code === SETUP_ERROR_CODES.emailTaken) {
    return "An account already uses this email. Enter a different email.";
  }
  if (code === SETUP_ERROR_CODES.unavailable) {
    return "Setup is no longer available. An administrator already exists.";
  }
  if (status === 429) return "Too many requests. Please wait a moment before trying again.";
  return "Unable to create the administrator. Please try again.";
}
