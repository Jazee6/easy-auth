import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { base32 } from "@better-auth/utils/base32";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet, type JWTPayload } from "jose";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

import { revokeOtherOwnAccountSessions, revokeOwnAccountSession } from "./account-session-service";
import { createEasyAuth } from "./auth-factory";
import { purgeExpiredAuthData } from "./maintenance";
import {
  addApplicationAccessAtomically,
  removeApplicationAccessAtomically,
  setApplicationAccessModeAtomically,
} from "./oauth-management";
import { oauthClientCreatePayload } from "./oauth-policy";
import { MAX_LOST_ACCESS_NOTIFICATIONS } from "./sign-out-notification-plugin";

const BASE_URL = "http://easy-auth.test";
const REDIRECT_URI = "https://app.example/callback";
const PASSWORD = "integration-password";
const VERIFIER = "sign-out-verifier-that-is-at-least-forty-three-characters";
const LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";
const HOUR_MS = 60 * 60 * 1_000;

let miniflare: Miniflare;
let database: D1Database;
let auth: ReturnType<typeof createEasyAuth>;
let ownerId: string;
let ownerCookie: string;
const backgroundTasks: Promise<unknown>[] = [];
let sequence = 0;
let resetCode = "";

/** Requests Easy Auth sent to applications, and how the next ones are answered. */
let deliveries: { url: string; token: string }[] = [];
let respond: () => Promise<Response>;
const originalFetch = globalThis.fetch;

beforeAll(async () => {
  miniflare = new Miniflare(
    convertV4MiniflareOptions({
      compatibilityDate: "2025-09-02",
      compatibilityFlags: ["nodejs_compat"],
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      d1Databases: { DB: "easy-auth-unified-sign-out-test" },
    }),
  );
  database = (await miniflare.getD1Database("DB")) as unknown as D1Database;

  const migrations = (await readdir("drizzle")).filter((path) => path.endsWith(".sql")).sort();
  for (const migration of migrations) {
    const statements = (await readFile(join("drizzle", migration), "utf8"))
      .split("--> statement-breakpoint")
      .map((statement) => statement.trim())
      .filter(Boolean)
      .map((statement) => database.prepare(statement));
    await database.batch(statements);
  }

  auth = createEasyAuth({
    environment: {
      DB: database,
      BETTER_AUTH_URL: BASE_URL,
      BETTER_AUTH_SECRET: "unified-sign-out-test-secret-32-chars",
    },
    sendAuthEmail: async (message) => {
      if (message.purpose === "password-reset") resetCode = message.otp;
    },
    captchaEnabled: false,
    tanstackCookiesEnabled: false,
    waitUntil(task) {
      backgroundTasks.push(task);
    },
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://app.example/logout")) return originalFetch(input, init);
    const token = new URLSearchParams(String(init?.body)).get("logout_token");
    deliveries.push({ url, token: token ?? "" });
    return respond();
  }) as typeof fetch;

  ownerId = await createAccount("owner", "admin");
  ownerCookie = await signIn("owner");
});

beforeEach(async () => {
  await settle();
  deliveries = [];
  respond = async () => new Response(null, { status: 204 });
  await database.prepare("DELETE FROM rate_limit").run();
});

afterAll(async () => {
  globalThis.fetch = originalFetch;
  await miniflare.dispose();
});

async function settle(): Promise<void> {
  while (backgroundTasks.length > 0) await Promise.all(backgroundTasks.splice(0));
}

function request(path: string, init: RequestInit = {}): Promise<Response> {
  return auth.handler(new Request(`${BASE_URL}/api/auth${path}`, init));
}

function postJson(path: string, body: unknown, cookie?: string): Promise<Response> {
  const headers = new Headers({ "content-type": "application/json", origin: BASE_URL });
  if (cookie) headers.set("cookie", cookie);
  return request(path, { method: "POST", headers, body: JSON.stringify(body) });
}

function responseCookie(response: Response): string {
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(";", 1)[0]);
  if (cookies.length === 0) throw new Error("Expected a Session cookie");
  return [...new Map(cookies.map((cookie) => [cookie.split("=", 1)[0], cookie])).values()].join(
    "; ",
  );
}

async function createAccount(slug: string, role = "user"): Promise<string> {
  await database.prepare("DELETE FROM rate_limit").run();
  const email = `${slug}@example.com`;
  const response = await postJson("/sign-up/email", { name: slug, email, password: PASSWORD });
  expect(response.status).toBe(200);
  const { user } = (await response.json()) as { user: { id: string } };
  await database
    .prepare("UPDATE user SET email_verified = 1, role = ? WHERE id = ?")
    .bind(role, user.id)
    .run();
  return user.id;
}

async function signIn(slug: string): Promise<string> {
  await database.prepare("DELETE FROM rate_limit").run();
  const response = await postJson("/sign-in/email", {
    email: `${slug}@example.com`,
    password: PASSWORD,
  });
  expect(response.status).toBe(200);
  return responseCookie(response);
}

async function currentSession(cookie: string) {
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  if (!session) throw new Error("Expected a Session");
  return session.session;
}

async function createClient(): Promise<string> {
  sequence += 1;
  const payload = oauthClientCreatePayload({
    name: "Notified client",
    applicationType: "web",
    authentication: "public",
    redirectUris: [REDIRECT_URI],
    postLogoutRedirectUris: ["https://app.example/"],
    signOutNotificationUrl: `https://app.example/logout/${sequence}`,
  });
  const client = await auth.api.adminCreateOAuthClient({
    headers: new Headers({ cookie: ownerCookie }),
    body: {
      ...payload,
      grant_types: [...payload.grant_types],
      response_types: [...payload.response_types],
    },
  });
  return client.client_id;
}

/** Signs the Session in to the application, like a browser going through consent. */
async function signInToApplication(clientId: string, cookie: string, scope = "openid") {
  const challenge = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(VERIFIER)),
  ).toString("base64url");
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope,
    state: "state",
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  const authorized = await request(`/oauth2/authorize?${query}`, {
    headers: { cookie, accept: "text/html" },
  });
  let target = new URL(authorized.headers.get("location") ?? "", BASE_URL);
  if (target.pathname === "/consent") {
    const consent = await postJson(
      "/oauth2/consent",
      { accept: true, oauth_query: target.search.slice(1) },
      cookie,
    );
    target = new URL(((await consent.json()) as { url: string }).url);
  }
  const response = await request("/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: REDIRECT_URI,
      code: target.searchParams.get("code") ?? "",
      code_verifier: VERIFIER,
    }),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as { access_token: string; id_token: string };
}

/** Waits for the notifications and checks each one the way an application must. */
async function receivedLogouts(): Promise<JWTPayload[]> {
  await settle();
  if (deliveries.length === 0) return [];
  const jwks = (await (await request("/jwks")).json()) as JSONWebKeySet;
  return Promise.all(
    deliveries.map(async ({ token }) => {
      const { payload, protectedHeader } = await jwtVerify(token, createLocalJWKSet(jwks), {
        issuer: `${BASE_URL}/api/auth`,
      });
      expect(protectedHeader.typ).toBe("logout+jwt");
      expect(payload.events).toEqual({ [LOGOUT_EVENT]: {} });
      expect(typeof payload.jti).toBe("string");
      expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(120);
      expect("nonce" in payload).toBe(false);
      return payload;
    }),
  );
}

function targets(logouts: JWTPayload[]) {
  return logouts.map(({ aud, sub, sid }) => ({ aud, sub, sid }));
}

async function setUp(slug: string, scope?: string) {
  const accountId = await createAccount(slug);
  const cookie = await signIn(slug);
  const clientId = await createClient();
  const tokens = await signInToApplication(clientId, cookie, scope);
  const { id: sessionId, token: sessionToken } = await currentSession(cookie);
  return { accountId, cookie, clientId, tokens, sessionId, sessionToken };
}

async function countSessions(accountId: string): Promise<number> {
  const total = await database
    .prepare("SELECT count(*) AS total FROM session WHERE user_id = ?")
    .bind(accountId)
    .first<number>("total");
  return total ?? 0;
}

describe("Session end notifies the applications used in it", () => {
  test("sign-out", async () => {
    const used = await setUp("sign-out");
    await createClient();
    expect((await postJson("/sign-out", {}, used.cookie)).status).toBe(200);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);
  });

  test("application-initiated sign-out", async () => {
    const used = await setUp("rp-initiated");
    const query = new URLSearchParams({
      id_token_hint: used.tokens.id_token,
      client_id: used.clientId,
      post_logout_redirect_uri: "https://app.example/",
    });
    await request(`/oauth2/end-session?${query}`, {
      headers: { cookie: used.cookie, accept: "text/html" },
    });
    expect(await countSessions(used.accountId)).toBe(0);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);
  });

  test("an Account ending one or all of its other Sessions", async () => {
    const first = await setUp("revoke-others");
    const current = await signIn("revoke-others");
    const service = {
      database,
      authApi: auth.api,
      headers: new Headers({ cookie: current }),
    };
    await revokeOwnAccountSession({ ...service, sessionId: first.sessionId });
    expect(targets(await receivedLogouts())).toEqual([
      { aud: first.clientId, sub: first.accountId, sid: first.sessionId },
    ]);

    deliveries = [];
    const others = [await signIn("revoke-others"), await signIn("revoke-others")];
    for (const cookie of others) await signInToApplication(first.clientId, cookie);
    const sessions = await Promise.all(others.map(currentSession));
    await revokeOtherOwnAccountSessions(service);
    const ended = (await receivedLogouts()).map((logout) => String(logout.sid));
    expect(ended.sort()).toEqual(sessions.map((session) => session.id).sort());
    expect(await countSessions(first.accountId)).toBe(1);
  });

  test("an Administrator ending one or all Sessions", async () => {
    const used = await setUp("admin-revoke");
    const single = await postJson(
      "/admin/revoke-user-session",
      { sessionToken: used.sessionToken },
      ownerCookie,
    );
    expect(single.status).toBe(200);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);

    deliveries = [];
    const cookie = await signIn("admin-revoke");
    await signInToApplication(used.clientId, cookie);
    const session = await currentSession(cookie);
    const all = await postJson(
      "/admin/revoke-user-sessions",
      { userId: used.accountId },
      ownerCookie,
    );
    expect(all.status).toBe(200);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: session.id },
    ]);
  });

  test("a ban, although it also deletes every token", async () => {
    const used = await setUp("banned");
    const response = await postJson(
      "/admin/ban-user",
      { userId: used.accountId, banReason: "Integration test" },
      ownerCookie,
    );
    expect(response.status).toBe(200);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);
  });

  test("a password reset", async () => {
    const used = await setUp("password-reset");
    const email = "password-reset@example.com";
    await postJson("/email-otp/request-password-reset", { email });
    await settle();
    const response = await postJson("/email-otp/reset-password", {
      email,
      otp: resetCode,
      password: "another-integration-password",
    });
    expect(response.status).toBe(200);
    expect(await countSessions(used.accountId)).toBe(0);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);
  });

  test("enabling and disabling Two-Factor Authentication", async () => {
    const used = await setUp("two-factor");
    const current = await signIn("two-factor");
    const enrollment = (await (
      await postJson("/two-factor/enable", { password: PASSWORD, method: "totp" }, current)
    ).json()) as { totpURI: string };
    const secret = new TextDecoder().decode(
      base32.decode(new URL(enrollment.totpURI).searchParams.get("secret") ?? ""),
    );
    const { code } = await auth.api.generateTOTP({ body: { secret } });
    const enabled = await postJson("/two-factor/verify-totp", { code }, current);
    expect(enabled.status).toBe(200);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);
    const introspection = await request("/oauth2/userinfo", {
      headers: { authorization: `Bearer ${used.tokens.access_token}` },
    });
    expect(introspection.status).toBe(401);

    // Signing in with the second factor is covered elsewhere; a stored Session is enough here.
    deliveries = [];
    const now = Date.now();
    await database.batch([
      database
        .prepare(
          "INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at) VALUES ('two-factor-remote', 'two-factor-remote', ?, ?, ?, ?)",
        )
        .bind(used.accountId, now + HOUR_MS, now, now),
      database
        .prepare(
          "INSERT INTO oauth_access_token (id, token, client_id, session_id, user_id, expires_at, created_at, scopes) VALUES ('two-factor-remote', 'two-factor-remote', ?, 'two-factor-remote', ?, ?, ?, '[]')",
        )
        .bind(used.clientId, used.accountId, now + HOUR_MS, now),
    ]);
    const disabled = await postJson(
      "/two-factor/disable",
      { password: PASSWORD },
      responseCookie(enabled),
    );
    expect(disabled.status).toBe(200);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: "two-factor-remote" },
    ]);
  });
});

describe("Notification delivery", () => {
  test("still finds the application after its tokens expired and were purged", async () => {
    const used = await setUp("purged");
    await database
      .prepare("UPDATE oauth_access_token SET expires_at = ? WHERE client_id = ?")
      .bind(Date.now() - 1, used.clientId)
      .run();
    await purgeExpiredAuthData(database, Date.now());
    await postJson("/sign-out", {}, used.cookie);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: used.clientId, sub: used.accountId, sid: used.sessionId },
    ]);
  });

  test("skips disabled clients", async () => {
    const used = await setUp("disabled-client");
    await database
      .prepare("UPDATE oauth_client SET disabled = 1 WHERE client_id = ?")
      .bind(used.clientId)
      .run();
    await postJson("/sign-out", {}, used.cookie);
    expect(await receivedLogouts()).toEqual([]);
  });

  test("ends the Session even when the application fails", async () => {
    const failures = [
      async () => new Response("failed", { status: 500 }),
      async () => Promise.reject(new DOMException("Timed out", "TimeoutError")),
    ];
    for (const [index, failure] of failures.entries()) {
      const used = await setUp(`failing-${index}`);
      deliveries = [];
      respond = failure;
      expect((await postJson("/sign-out", {}, used.cookie)).status).toBe(200);
      expect((await receivedLogouts()).length).toBe(1);
      expect(await countSessions(used.accountId)).toBe(0);
    }
  });
});

describe("Losing access notifies the application", () => {
  function mutation(clientId: string, action: "set-access-mode" | "add-access" | "remove-access") {
    return {
      clientId,
      ownerUserId: ownerId,
      audit: {
        id: crypto.randomUUID(),
        actorUserId: ownerId,
        clientName: "Notified client",
        action,
        summary: "{}",
        createdAt: Date.now(),
      },
    };
  }

  function notify(clientId: string, accountIds: string[]) {
    return auth.api.notifyLostApplicationAccess({
      body: { targets: accountIds.map((accountId) => ({ clientId, accountId })) },
    });
  }

  test("restricting access reports only Accounts that authorized it and are not listed", async () => {
    const lost = await setUp("lost-access");
    const kept = await createAccount("kept-access");
    await signInToApplication(lost.clientId, await signIn("kept-access"));
    await createAccount("never-used");
    await addApplicationAccessAtomically(database, {
      ...mutation(lost.clientId, "add-access"),
      accountId: kept,
    });

    const restrict = () =>
      setApplicationAccessModeAtomically(database, {
        ...mutation(lost.clientId, "set-access-mode"),
        accessMode: "restricted",
      });
    expect(await restrict()).toEqual([lost.accountId]);

    const removed = await removeApplicationAccessAtomically(database, {
      ...mutation(lost.clientId, "remove-access"),
      accountId: kept,
    });
    expect(removed).toEqual([kept]);
  });

  test("leaving the list of an application open to everyone loses nothing", async () => {
    const used = await setUp("open-access");
    await addApplicationAccessAtomically(database, {
      ...mutation(used.clientId, "add-access"),
      accountId: used.accountId,
    });
    const removed = await removeApplicationAccessAtomically(database, {
      ...mutation(used.clientId, "remove-access"),
      accountId: used.accountId,
    });
    expect(removed).toEqual([]);
  });

  test("sends a Logout Token for the whole Account, without a Session", async () => {
    const clientId = await createClient();
    await notify(clientId, ["account-1", "account-2"]);
    expect(targets(await receivedLogouts())).toEqual([
      { aud: clientId, sub: "account-1", sid: undefined },
      { aud: clientId, sub: "account-2", sid: undefined },
    ]);
  });

  test("skips clients without a URL or disabled, and never fails the caller", async () => {
    const clientId = await createClient();
    respond = async () => Promise.reject(new Error("Unreachable"));
    await notify(clientId, ["account-1"]);
    expect((await receivedLogouts()).length).toBe(1);

    deliveries = [];
    await database
      .prepare("UPDATE oauth_client SET disabled = 1 WHERE client_id = ?")
      .bind(clientId)
      .run();
    const silent = await createClient();
    await database
      .prepare("UPDATE oauth_client SET backchannel_logout_uri = NULL WHERE client_id = ?")
      .bind(silent)
      .run();
    await notify(clientId, ["account-1"]);
    await notify(silent, ["account-1"]);
    expect(await receivedLogouts()).toEqual([]);
  });

  test("stays within the outgoing request limit", async () => {
    const clientId = await createClient();
    await notify(
      clientId,
      Array.from({ length: MAX_LOST_ACCESS_NOTIFICATIONS + 5 }, (_, index) => `account-${index}`),
    );
    expect((await receivedLogouts()).length).toBe(MAX_LOST_ACCESS_NOTIFICATIONS);
  });

  test("cannot be triggered over HTTP", async () => {
    const response = await postJson("/notify-lost-application-access", { targets: [] });
    expect(response.status).toBe(404);
  });
});
