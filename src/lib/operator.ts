import * as v from "valibot";

import type { AuthEnvironment } from "./auth-environment";
import { emailSchema } from "./auth-policy";

export interface Operator {
  name: string | null;
  contact: { label: string; href: string | null } | null;
}

/** An email address or HTTPS URL becomes a link; any other contact is shown as plain text. */
function getContactHref(contact: string): string | null {
  if (v.is(emailSchema, contact)) return `mailto:${contact}`;
  try {
    return new URL(contact).protocol === "https:" ? contact : null;
  } catch {
    return null;
  }
}

export function getOperator(
  environment: Pick<AuthEnvironment, "OPERATOR_NAME" | "OPERATOR_CONTACT">,
): Operator {
  const contact = environment.OPERATOR_CONTACT?.trim();
  return {
    name: environment.OPERATOR_NAME?.trim() || null,
    contact: contact ? { label: contact, href: getContactHref(contact) } : null,
  };
}
