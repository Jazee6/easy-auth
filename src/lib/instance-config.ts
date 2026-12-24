import { getRouteApi, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";

import { auth } from "./auth";
import {
  getEnabledExternalIdentityProviders,
  isRegistrationOpen,
  type AuthEnvironment,
} from "./auth-environment";
import { isOfficialInstance } from "./official-site";
import { getOperator } from "./operator";
import { isSetupAvailable } from "./setup-plugin";
import { resolveTurnstileSiteKey } from "./turnstile-site-key";

const environment = env as AuthEnvironment;

/** The deployment settings every page may show; the root route loads them once. */
export const fetchInstanceConfig = createServerFn({ method: "GET" }).handler(() => ({
  externalIdentityProviders: getEnabledExternalIdentityProviders(environment),
  isRegistrationOpen: isRegistrationOpen(environment),
  operator: getOperator(environment),
  turnstileSiteKey: resolveTurnstileSiteKey(environment),
}));

const rootRoute = getRouteApi("__root__");

export function useInstanceConfig() {
  return rootRoute.useLoaderData();
}

export const fetchSetupAvailability = createServerFn({ method: "GET" }).handler(() =>
  isSetupAvailable(environment.DB, environment.SETUP_TOKEN),
);

/** Presentation-only (Cookie Cache): exposes whether a Session exists, never its contents. */
const fetchLandingAccess = createServerFn({ method: "GET" }).handler(async () => {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  return {
    isShown: import.meta.env.DEV || isOfficialInstance(environment.BETTER_AUTH_URL ?? ""),
    hasSession: Boolean(session?.session),
  };
});

/** Self-hosted instances have no product page, so their home is the login page or the profile. */
export async function loadLandingPage(): Promise<{ hasSession: boolean }> {
  const { isShown, hasSession } = await fetchLandingAccess();
  if (!isShown) throw redirect({ to: hasSession ? "/profile" : "/login", replace: true });
  return { hasSession };
}
