import { externalIdentityProviders, type ExternalIdentityProvider } from "./auth-policy";

export interface AuthEnvironment {
  DB: D1Database;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  /** "open" (default) or "closed". */
  REGISTRATION?: string;
  /** Enables /setup until the first Administrator exists. */
  SETUP_TOKEN?: string;
  OPERATOR_NAME?: string;
  OPERATOR_CONTACT?: string;
}

export const SETUP_TOKEN_MIN_LENGTH = 32;

export const requiredProductionAuthEnvironment = [
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
] as const satisfies ReadonlyArray<keyof AuthEnvironment>;

const providerCredentialKeys = {
  google: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  github: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
} as const satisfies Record<
  ExternalIdentityProvider,
  readonly [clientId: keyof AuthEnvironment, clientSecret: keyof AuthEnvironment]
>;

/** The provider's credentials, or null when this instance does not offer it. */
export function getExternalIdentityCredentials(
  environment: AuthEnvironment,
  provider: ExternalIdentityProvider,
): { clientId: string; clientSecret: string } | null {
  const [idKey, secretKey] = providerCredentialKeys[provider];
  const clientId = environment[idKey]?.trim();
  const clientSecret = environment[secretKey]?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function getEnabledExternalIdentityProviders(
  environment: AuthEnvironment,
): ExternalIdentityProvider[] {
  return externalIdentityProviders.filter((provider) =>
    getExternalIdentityCredentials(environment, provider),
  );
}

/** Anything other than an absent value or "open" closes registration, so a typo never opens it. */
export function isRegistrationOpen(environment: Pick<AuthEnvironment, "REGISTRATION">): boolean {
  const mode = environment.REGISTRATION?.trim();
  return !mode || mode === "open";
}

/**
 * Production builds must fail loudly on missing or contradictory configuration
 * instead of falling back to localhost passkeys or empty secrets.
 */
export function assertProductionAuthEnvironment(environment: AuthEnvironment): void {
  const missing: string[] = requiredProductionAuthEnvironment.filter(
    (key) => !environment[key]?.trim(),
  );
  // An external identity provider is optional, but half of its credentials is a mistake.
  for (const provider of externalIdentityProviders) {
    const absent = providerCredentialKeys[provider].filter((key) => !environment[key]?.trim());
    if (absent.length === 1) missing.push(...absent);
  }
  if (missing.length > 0) {
    throw new Error(`Missing required Easy Auth configuration: ${missing.join(", ")}`);
  }

  const registration = environment.REGISTRATION?.trim();
  if (registration && registration !== "open" && registration !== "closed") {
    throw new Error('Invalid Easy Auth configuration: REGISTRATION must be "open" or "closed"');
  }

  const setupToken = environment.SETUP_TOKEN?.trim();
  if (setupToken && setupToken.length < SETUP_TOKEN_MIN_LENGTH) {
    throw new Error(
      `Invalid Easy Auth configuration: SETUP_TOKEN must have at least ${SETUP_TOKEN_MIN_LENGTH} characters`,
    );
  }
}
