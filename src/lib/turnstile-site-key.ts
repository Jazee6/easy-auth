import type { AuthEnvironment } from "./auth-environment";

/** Instances that inlined the key at build time keep working without the runtime value. */
export function resolveTurnstileSiteKey(
  environment: Pick<AuthEnvironment, "TURNSTILE_SITE_KEY">,
): string | undefined {
  return environment.TURNSTILE_SITE_KEY?.trim() || import.meta.env.VITE_TURNSTILE_SITE_KEY;
}
