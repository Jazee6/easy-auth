import { isExternalIdentityProvider, type ExternalIdentityProvider } from "./auth-policy";

export interface SecuritySearch {
  status?: string;
  error?: string;
  provider?: ExternalIdentityProvider;
  resume?: "add-passkey";
}

/** Outcomes that linking an identity or signing in again hands back to the Security page. */
export function parseSecuritySearch(search: Record<string, unknown>): SecuritySearch {
  return {
    ...(typeof search.status === "string" ? { status: search.status } : {}),
    ...(typeof search.error === "string" ? { error: search.error } : {}),
    ...(isExternalIdentityProvider(search.provider) ? { provider: search.provider } : {}),
    ...(search.resume === "add-passkey" ? { resume: "add-passkey" as const } : {}),
  };
}
