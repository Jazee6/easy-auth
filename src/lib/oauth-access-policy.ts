import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { APIError } from "@better-auth/core/error";
import { decodeBasicCredentials } from "@better-auth/core/oauth2";
import { getOAuthProviderState, type oauthProvider } from "@better-auth/oauth-provider";

import { APPLICATION_ACCESS_DENIED_PATH, hasApplicationAccess } from "./oauth-access";

type OAuthProviderOptions = Parameters<typeof oauthProvider>[0];

/** The provider records the authorization request before it runs any postLogin callback. */
async function getAuthorizingClientId(): Promise<string | null> {
  const state = await getOAuthProviderState();
  return state?.query ? new URLSearchParams(state.query).get("client_id") : null;
}

/**
 * The client that authenticated at the token endpoint, with the provider's precedence: Basic
 * credentials first, then the body. The provider has already verified them at this point.
 */
function getTokenRequestClientId(): string | null {
  const context = tryGetCurrentAuthEndpointContext();
  const headers = context?.request?.headers ?? context?.headers;
  const authorization = headers?.get("authorization");
  if (authorization && /^Basic +/i.test(authorization)) {
    return decodeBasicCredentials(authorization).clientId;
  }
  const clientId: unknown = context?.body?.client_id;
  return typeof clientId === "string" ? clientId : null;
}

/**
 * Enforces Application Access Lists through the OAuth provider's own callbacks. A request
 * whose client cannot be determined is refused.
 */
export function createApplicationAccessPolicy(
  database: D1Database,
): Required<Pick<OAuthProviderOptions, "postLogin" | "customTokenResponseFields">> {
  const isAllowed = async (clientId: string | null | undefined, accountId: string) =>
    Boolean(clientId) && (await hasApplicationAccess(database, clientId!, accountId));

  return {
    postLogin: {
      page: APPLICATION_ACCESS_DENIED_PATH,
      // Runs before consent, so an Account is never asked to approve what it cannot use.
      async shouldRedirect({ user }) {
        return !(await isAllowed(await getAuthorizingClientId(), user.id));
      },
      // Runs before consent is stored and before every code is issued. It covers access that
      // was removed while the consent page was open, when shouldRedirect is skipped.
      async consentReferenceId({ user }) {
        if (!(await isAllowed(await getAuthorizingClientId(), user.id))) {
          throw APIError.from("FORBIDDEN", {
            code: "APPLICATION_ACCESS_DENIED",
            message: "This account does not have access to this application.",
          });
        }
        return undefined;
      },
    },
    // Runs on every code exchange and refresh before the provider writes any token.
    async customTokenResponseFields({ user, verificationValue }) {
      const clientId = verificationValue?.query.client_id ?? getTokenRequestClientId();
      if (user && !(await isAllowed(clientId, user.id))) {
        throw new APIError("BAD_REQUEST", {
          error: "invalid_grant",
          error_description: "The account does not have access to this application",
        });
      }
      return {};
    },
  };
}
