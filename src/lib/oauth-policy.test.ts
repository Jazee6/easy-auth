import { describe, expect, test } from "bun:test";
import { oauthProvider } from "@better-auth/oauth-provider";

import {
  clientRegistrationSchema,
  clientUpdateSchema,
  getOAuthContinuationPayload,
  getOAuthManagementActionError,
  getPendingOAuthVerificationUrl,
  hasAdministratorRole,
  isDirectOAuthManagementPath,
  oauthClientCreatePayload,
  parseStoredStringArray,
  getSecretRotationAuditSummary,
  redactAuditSummary,
  getScopeLabel,
  supportedScopes,
  translateOAuthManagementError,
  validateOAuthPostLogoutRedirectUris,
  validateOAuthRedirectUris,
  validateSignOutNotificationUrl,
} from "./oauth-policy";
import * as v from "valibot";

describe("OAuth management policy", () => {
  test("recognizes only the administrator role", () => {
    expect(hasAdministratorRole("admin")).toBe(true);
    expect(hasAdministratorRole("user,admin")).toBe(true);
    expect(hasAdministratorRole("user, admin")).toBe(true);
    expect(hasAdministratorRole("user")).toBe(false);
    expect(hasAdministratorRole(undefined)).toBe(false);
  });

  test("allows the three supported client combinations", () => {
    for (const input of [
      { name: "Web confidential", applicationType: "web", authentication: "confidential" },
      { name: "Web public", applicationType: "web", authentication: "public" },
      { name: "Native public", applicationType: "native", authentication: "public" },
    ] as const) {
      expect(
        v.safeParse(clientRegistrationSchema, {
          ...input,
          redirectUris: ["https://client.example/callback"],
          postLogoutRedirectUris: [],
          signOutNotificationUrl: "",
        }).success,
      ).toBe(true);
    }
  });

  test("rejects Native confidential clients", () => {
    expect(
      v.safeParse(clientRegistrationSchema, {
        name: "Native secret",
        applicationType: "native",
        authentication: "confidential",
        redirectUris: ["com.example.app:/callback"],
        postLogoutRedirectUris: [],
        signOutNotificationUrl: "",
      }).success,
    ).toBe(false);
  });

  test("rejects redirect URIs that are not absolute URIs", () => {
    expect(
      v.safeParse(clientRegistrationSchema, {
        name: "Web app",
        applicationType: "web",
        authentication: "confidential",
        redirectUris: ["app.example/callback"],
        postLogoutRedirectUris: [],
        signOutNotificationUrl: "",
      }).success,
    ).toBe(false);
  });

  test("builds a fixed least-privilege registration payload", () => {
    expect(
      oauthClientCreatePayload({
        name: " Example App ",
        applicationType: "web",
        authentication: "confidential",
        redirectUris: [
          "https://client.example/callback",
          "https://client.example/second",
          "https://client.example/callback",
        ],
        postLogoutRedirectUris: [" https://client.example/ ", "https://client.example/"],
        signOutNotificationUrl: "",
      }),
    ).toEqual({
      client_name: "Example App",
      application_type: "web",
      redirect_uris: ["https://client.example/callback", "https://client.example/second"],
      post_logout_redirect_uris: ["https://client.example/"],
      token_endpoint_auth_method: "client_secret_basic",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: "openid profile email offline_access",
      require_pkce: true,
      client_secret_expires_at: 0,
      client_credentials_scopes: [],
      skip_consent: false,
      enable_end_session: true,
      subject_type: "public",
    });
  });

  test("omits post-logout redirect URIs when none are registered", () => {
    const payload = oauthClientCreatePayload({
      name: "Example App",
      applicationType: "web",
      authentication: "public",
      redirectUris: ["https://client.example/callback"],
      postLogoutRedirectUris: [" "],
      signOutNotificationUrl: "",
    });
    expect("post_logout_redirect_uris" in payload).toBe(false);
    expect(payload.enable_end_session).toBe(true);
  });

  test("explains why a sign-out notification URL is refused", () => {
    expect(validateSignOutNotificationUrl("https://app.example/logout?tenant=1")).toBeNull();
    for (const [url, reason] of [
      ["app.example/logout", "Enter a full URL"],
      ["http://app.example/logout", "must use HTTPS"],
      ["https://user:secret@app.example/logout", "cannot contain credentials"],
      ["https://app.example/logout#", "cannot contain a fragment"],
      ["https://localhost/logout", "must use a public host"],
      ["https://192.168.1.10/logout", "must use a public host"],
      ["https://169.254.169.254/logout", "must use a public host"],
      ["https://[::1]/logout", "must use a public host"],
      ["https://[::ffff:10.0.0.1]/logout", "must use a public host"],
    ]) {
      const error = validateSignOutNotificationUrl(url);
      expect({ url, explained: error?.includes(reason) }).toEqual({ url, explained: true });
      expect(translateOAuthManagementError(new Error(error ?? ""))).toBe(error ?? "");
    }
  });

  test("accepts sign-out notifications only for Web applications", () => {
    const input = {
      clientId: "client",
      name: "App",
      authentication: "public",
      redirectUris: ["https://app.example/callback"],
      postLogoutRedirectUris: [],
      signOutNotificationUrl: " https://app.example/logout ",
    } as const;
    for (const schema of [clientRegistrationSchema, clientUpdateSchema]) {
      expect(v.safeParse(schema, { ...input, applicationType: "native" }).success).toBe(false);
      const web = v.parse(schema, { ...input, applicationType: "web" });
      expect(web.signOutNotificationUrl).toBe("https://app.example/logout");
      expect(
        v.safeParse(schema, {
          ...input,
          applicationType: "native",
          signOutNotificationUrl: "",
        }).success,
      ).toBe(true);
    }
  });

  test("registers a sign-out notification URL only when there is one", () => {
    const input = {
      name: "App",
      applicationType: "web",
      authentication: "public",
      redirectUris: ["https://app.example/callback"],
      postLogoutRedirectUris: [],
    } as const;
    const register = (signOutNotificationUrl: string) =>
      oauthClientCreatePayload({
        ...input,
        redirectUris: [...input.redirectUris],
        postLogoutRedirectUris: [],
        signOutNotificationUrl,
      });
    expect(register("https://app.example/logout").backchannel_logout_uri).toBe(
      "https://app.example/logout",
    );
    expect("backchannel_logout_uri" in register("")).toBe(false);
  });

  test("validates optional post-logout redirect URIs with the redirect URI rules", () => {
    expect(validateOAuthPostLogoutRedirectUris([], "web")).toBeNull();
    expect(validateOAuthPostLogoutRedirectUris(["https://client.example/"], "web")).toBeNull();
    expect(
      validateOAuthPostLogoutRedirectUris(["com.example-app:/signed-out"], "native"),
    ).toBeNull();
    const webError = validateOAuthPostLogoutRedirectUris(["http://localhost:3000/"], "web");
    expect(webError).toBe(
      "Post-logout redirect URIs: Web clients require HTTPS redirect URIs on non-loopback hosts.",
    );
    expect(translateOAuthManagementError(new Error(webError ?? ""))).toBe(
      "Post-logout redirect URIs of a web application must use HTTPS and cannot point to this device.",
    );
    expect(
      translateOAuthManagementError(
        new Error(validateOAuthPostLogoutRedirectUris(["com.example:foo"], "native") ?? ""),
      ),
    ).toBe(
      "Post-logout redirect URIs of a native application must be claimed HTTPS, exact loopback, or reverse-domain scheme addresses.",
    );
  });

  test("audit summaries never retain credential values", () => {
    const redacted = redactAuditSummary({
      changed: ["name", "client_secret", "access_token", "refresh_token"],
      client_secret: "ea_cs_secret",
    });
    expect(redacted).toContain("name");
    expect(redacted.includes("secret")).toBe(false);
    expect(redacted.includes("token")).toBe(false);
  });

  test("keeps a non-empty audit summary for secret rotation", () => {
    expect(JSON.parse(getSecretRotationAuditSummary())).toEqual({ rotated: true });
  });

  test("blocks direct client mutation and non-atomic consent deletion paths", () => {
    for (const path of [
      "/oauth2/create-client",
      "/oauth2/update-client",
      "/oauth2/client/rotate-secret",
      "/oauth2/client/rotate-keys",
      "/oauth2/delete-client",
      "/oauth2/delete-consent",
      "/oauth2/update-consent",
    ]) {
      expect(isDirectOAuthManagementPath(path)).toBe(true);
    }
    expect(isDirectOAuthManagementPath("/oauth2/get-clients")).toBe(false);
  });

  test("reviews every HTTP endpoint the installed OAuth provider exposes", () => {
    // Protocol and read-only endpoints reviewed as safe to leave reachable over HTTP.
    const reviewedHttpPaths = new Set([
      "/oauth2/authorize",
      "/oauth2/consent",
      "/oauth2/continue",
      "/oauth2/end-session",
      "/oauth2/end-session/confirm",
      "/oauth2/get-client",
      "/oauth2/get-clients",
      "/oauth2/get-consent",
      "/oauth2/get-consents",
      "/oauth2/introspect",
      "/oauth2/public-client",
      "/oauth2/public-client-prelogin",
      "/oauth2/register",
      "/oauth2/revoke",
      "/oauth2/token",
      "/oauth2/userinfo",
    ]);
    const endpoints = Object.values(
      oauthProvider({ loginPage: "/login", consentPage: "/consent" }).endpoints,
    ) as { path: string; options: { metadata?: { SERVER_ONLY?: boolean } } }[];
    const httpPaths = endpoints
      .filter((endpoint) => !endpoint.options.metadata?.SERVER_ONLY)
      .map((endpoint) => endpoint.path);
    expect(httpPaths).toContain("/oauth2/token");
    expect(
      httpPaths.filter(
        (path) => !reviewedHttpPaths.has(path) && !isDirectOAuthManagementPath(path),
      ),
    ).toEqual([]);
  });

  test("uses the provider post-login continuation mode by default", () => {
    expect(getOAuthContinuationPayload()).toEqual({ postLogin: true });
    expect(getOAuthContinuationPayload({ created: true })).toEqual({ created: true });
  });

  test("explains rejected Native redirect URIs instead of the generic hint", () => {
    for (const uri of [
      "https://localhost/callback",
      "http://app.example/callback",
      "myapp://callback",
    ]) {
      const error = new Error(validateOAuthRedirectUris([uri], "native") ?? "");
      expect(translateOAuthManagementError(error)).toBe(
        "Redirect URIs of a native application must be claimed HTTPS, exact loopback, or reverse-domain scheme addresses.",
      );
    }
  });

  test("preserves the signed authorization query through email verification", () => {
    const result = getPendingOAuthVerificationUrl(
      "?client_id=client-1&state=state-1&sig=signed&ba_param=client_id",
      { email: " User@Example.com " },
    );
    expect(result).toBe(
      "/verify-email?client_id=client-1&state=state-1&sig=signed&ba_param=client_id&email=user%40example.com",
    );
    expect(
      getPendingOAuthVerificationUrl("?client_id=client-1&sig=signed", {
        email: "user@example.com",
        codeSent: true,
      }),
    ).toBe("/verify-email?client_id=client-1&sig=signed&email=user%40example.com&codeSent=true");
    expect(
      getPendingOAuthVerificationUrl("?client_id=client-1", { email: "user@example.com" }),
    ).toBeNull();
  });

  test("validates redirect URI policy before atomic client updates", () => {
    expect(validateOAuthRedirectUris(["https://client.example/callback"], "web")).toBeNull();
    for (const unsafeWebRedirect of [
      "http://127.0.0.1:4000/callback",
      "https://127.0.0.2/callback",
      "https://[0:0:0:0:0:0:0:1]/callback",
      "https://localhost./callback",
    ]) {
      expect(validateOAuthRedirectUris([unsafeWebRedirect], "web")).toBe(
        "Web clients require HTTPS redirect URIs on non-loopback hosts.",
      );
    }
    expect(validateOAuthRedirectUris(["http://127.0.0.1:4000/callback"], "native")).toBeNull();
    expect(validateOAuthRedirectUris(["http://127.0.0.2:4000/callback"], "native")).toBe(
      "Native HTTP redirects must use an exact loopback host.",
    );
  });

  test("shares provider-compatible native redirect URI validation between registration and updates", () => {
    const nativeRedirect = "com.example-app:/callback";
    expect(
      v.safeParse(clientRegistrationSchema, {
        name: "Native app",
        applicationType: "native",
        authentication: "public",
        redirectUris: [nativeRedirect],
        postLogoutRedirectUris: [],
        signOutNotificationUrl: "",
      }).success,
    ).toBe(true);
    expect(
      v.safeParse(clientUpdateSchema, {
        clientId: "client-native",
        name: "Native app",
        applicationType: "native",
        authentication: "public",
        redirectUris: [nativeRedirect],
        postLogoutRedirectUris: [],
        signOutNotificationUrl: "",
      }).success,
    ).toBe(true);
    expect(validateOAuthRedirectUris([nativeRedirect], "native")).toBeNull();
    expect(validateOAuthRedirectUris(["com.example:foo"], "native")).toBe(
      "Native private-use redirect schemes must be authority-free reverse-domain names.",
    );
    expect(validateOAuthRedirectUris([nativeRedirect], "web")).toBe(
      "Web clients require HTTPS redirect URIs on non-loopback hosts.",
    );
  });

  test("maps provider failures to stable management guidance", () => {
    expect(
      translateOAuthManagementError({
        message: "web clients require https redirect URIs on non-loopback hosts",
      }),
    ).toBe("Redirect URIs of a web application must use HTTPS and cannot point to this device.");
    expect(translateOAuthManagementError(new Error("raw framework details"))).toBe(
      "Unable to save the client. Check the redirect URIs and try again.",
    );
    expect(getOAuthManagementActionError("status", new Error("raw database details"))).toBe(
      "Unable to change the client status. Try again.",
    );
    expect(getOAuthManagementActionError("rotate", new Error("raw framework details"))).toBe(
      "Unable to rotate the client secret. The current one still works.",
    );
    expect(getOAuthManagementActionError("delete", new Error("raw provider details"))).toBe(
      "Unable to delete the client. Try again.",
    );
  });

  test("explains every supported scope and keeps the name of an unknown one", () => {
    for (const scope of supportedScopes) expect(getScopeLabel(scope) === scope).toBe(false);
    expect(getScopeLabel("custom:read")).toBe("custom:read");
  });
});

describe("parseStoredStringArray", () => {
  test("returns plain arrays filtered to strings", () => {
    expect(parseStoredStringArray(["a", "b"])).toEqual(["a", "b"]);
    expect(parseStoredStringArray(["a", 1, null, "b"])).toEqual(["a", "b"]);
  });

  test("parses JSON-encoded strings", () => {
    expect(parseStoredStringArray('["https://a.example/cb"]')).toEqual(["https://a.example/cb"]);
  });

  test("returns empty for invalid payloads", () => {
    expect(parseStoredStringArray("not json")).toEqual([]);
    expect(parseStoredStringArray("42")).toEqual([]);
    expect(parseStoredStringArray(null)).toEqual([]);
    expect(parseStoredStringArray({ a: 1 })).toEqual([]);
  });
});
