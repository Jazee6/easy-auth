import { createAuthClient } from "better-auth/react";
import {
  adminClient,
  emailOTPClient,
  lastLoginMethodClient,
  twoFactorClient,
} from "better-auth/client/plugins";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { passkeyClient } from "@better-auth/passkey/client";

import { getPostLogoutRedirect } from "./auth-policy";
import { getOAuthContinuationPayload, type PendingOAuthContinuation } from "./oauth-policy";
import { getTwoFactorChallengeUrl } from "./two-factor-challenge";

export const authClient = createAuthClient({
  plugins: [
    lastLoginMethodClient(),
    adminClient(),
    emailOTPClient(),
    twoFactorClient({
      onTwoFactorRedirect() {
        if (typeof window !== "undefined") {
          window.location.assign(getTwoFactorChallengeUrl(window.location.search));
        }
      },
    }),
    oauthProviderClient(),
    passkeyClient(),
  ],
});

/** Leaves with a full page load so no cached data of the signed-out Account stays in memory. */
export function redirectAfterLogout(): void {
  window.location.assign(getPostLogoutRedirect());
}

/** Signs out and restarts the pending authorization at the login page with its signed query. */
export async function signInWithAnotherAccount(): Promise<void> {
  const result = await authClient.signOut();
  if (result.error) throw result.error;
  window.location.assign(`/login${window.location.search}`);
}

export function hasPendingOAuthFlow(): boolean {
  if (typeof window === "undefined") return false;
  const search = new URLSearchParams(window.location.search);
  return search.has("sig") && search.has("client_id");
}

export async function continuePendingOAuth(options?: PendingOAuthContinuation): Promise<boolean> {
  if (!hasPendingOAuthFlow()) return false;
  const result = await authClient.oauth2.continue(getOAuthContinuationPayload(options));
  if (result.error) throw new Error(result.error.message ?? "Unable to continue authorization");
  return isRedirecting(result.data);
}

/** Returns an error message, or null when the browser is leaving for the requesting application. */
export async function submitOAuthConsent(accept: boolean): Promise<string | null> {
  const result = await authClient.oauth2.consent({ accept });
  if (!result.error && isRedirecting(result.data)) return null;
  return result.error?.message ?? "Unable to complete authorization.";
}

/**
 * Better Auth's client already navigates to `url` when a response has `redirect: true`.
 * Navigating again here would load the callback twice and reuse the single-use authorization code.
 */
function isRedirecting(data: unknown): boolean {
  return typeof data === "object" && data !== null && "redirect" in data && data.redirect === true;
}
