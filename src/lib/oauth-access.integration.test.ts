import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

import { createEasyAuth } from "./auth-factory";
import {
  APPLICATION_ACCESS_DENIED_PATH,
  countAccountsLosingAccess,
  hasApplicationAccess,
  listApplicationAccess,
  searchAccessCandidates,
  type ApplicationAccessMode,
} from "./oauth-access";
import {
  addApplicationAccessAtomically,
  deleteOAuthClientAtomically,
  removeApplicationAccessAtomically,
  setApplicationAccessModeAtomically,
} from "./oauth-management";
import { oauthClientCreatePayload } from "./oauth-policy";

const BASE_URL = "http://easy-auth.test";
const REDIRECT_URI = "https://access-client.example/callback";
const PASSWORD = "integration-password";
const VERIFIER = "access-verifier-that-is-at-least-forty-three-characters-long";
const SCOPE = "openid email offline_access";

let miniflare: Miniflare;
let database: D1Database;
let auth: ReturnType<typeof createEasyAuth>;
let ownerId: string;
let ownerCookie: string;
let memberId: string;
let memberCookie: string;

beforeAll(async () => {
  miniflare = new Miniflare(
    convertV4MiniflareOptions({
      compatibilityDate: "2025-09-02",
      compatibilityFlags: ["nodejs_compat"],
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      d1Databases: { DB: "easy-auth-access-test" },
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
      BETTER_AUTH_SECRET: "access-integration-test-secret-32-chars",
    },
    sendAuthEmail: async () => {},
    captchaEnabled: false,
    tanstackCookiesEnabled: false,
  });

  ownerId = await createAccount("owner", "admin");
  memberId = await createAccount("member");
  ownerCookie = await signIn("owner");
  memberCookie = await signIn("member");
});

afterAll(async () => {
  await miniflare.dispose();
});

beforeEach(async () => {
  await database.prepare("DELETE FROM rate_limit").run();
});

function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("origin", BASE_URL);
  return auth.handler(new Request(`${BASE_URL}/api/auth${path}`, { ...init, headers }));
}

function postJson(path: string, body: unknown, cookie = ""): Promise<Response> {
  return request(path, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
}

async function createAccount(name: string, role = "user"): Promise<string> {
  await database.prepare("DELETE FROM rate_limit").run();
  const response = await postJson("/sign-up/email", {
    name,
    email: `${name}@example.com`,
    password: PASSWORD,
  });
  const { user } = (await response.json()) as { user: { id: string } };
  await database
    .prepare("UPDATE user SET email_verified = 1, role = ? WHERE id = ?")
    .bind(role, user.id)
    .run();
  return user.id;
}

async function signIn(name: string): Promise<string> {
  const response = await postJson("/sign-in/email", {
    email: `${name}@example.com`,
    password: PASSWORD,
  });
  const cookie = response.headers.getSetCookie()[0]?.split(";", 1)[0];
  if (!cookie) throw new Error("Sign in did not set a session cookie");
  return cookie;
}

interface TestClient {
  clientId: string;
  secret?: string;
}

async function createClient(
  accessMode: ApplicationAccessMode,
  authentication: "public" | "confidential" = "public",
): Promise<TestClient> {
  const payload = oauthClientCreatePayload({
    name: "Access client",
    applicationType: "web",
    authentication,
    redirectUris: [REDIRECT_URI],
    postLogoutRedirectUris: [],
    signOutNotificationUrl: "",
  });
  const created = await auth.api.adminCreateOAuthClient({
    headers: new Headers({ cookie: ownerCookie }),
    body: {
      ...payload,
      grant_types: [...payload.grant_types],
      response_types: [...payload.response_types],
    },
  });
  if (accessMode === "restricted") await setMode(created.client_id, "restricted");
  return { clientId: created.client_id, secret: created.client_secret };
}

function mutation(clientId: string, action: "set-access-mode" | "add-access" | "remove-access") {
  return {
    clientId,
    ownerUserId: ownerId,
    audit: {
      id: crypto.randomUUID(),
      actorUserId: ownerId,
      clientName: "Access client",
      action,
      summary: "{}",
      createdAt: Date.now(),
    },
  };
}

function setMode(clientId: string, accessMode: ApplicationAccessMode): Promise<string[]> {
  return setApplicationAccessModeAtomically(database, {
    ...mutation(clientId, "set-access-mode"),
    accessMode,
  });
}

function addAccess(clientId: string, accountId: string): Promise<void> {
  return addApplicationAccessAtomically(database, {
    ...mutation(clientId, "add-access"),
    accountId,
  });
}

function removeAccess(clientId: string, accountId: string): Promise<string[]> {
  return removeApplicationAccessAtomically(database, {
    ...mutation(clientId, "remove-access"),
    accountId,
  });
}

/** Changes the list without the token cleanup, so only the check at issuance can refuse. */
async function removeFromListOnly(clientId: string, accountId: string): Promise<void> {
  await database
    .prepare("DELETE FROM oauth_client_access WHERE client_id = ? AND user_id = ?")
    .bind(clientId, accountId)
    .run();
}

async function authorize(
  clientId: string,
  cookie: string,
  extra: Record<string, string> = {},
): Promise<URL> {
  const challenge = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(VERIFIER)),
  ).toString("base64url");
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: SCOPE,
    state: "access-state",
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...extra,
  });
  const response = await request(`/oauth2/authorize?${query.toString()}`, {
    headers: { cookie, accept: "text/html" },
  });
  const location = response.headers.get("location");
  if (!location) throw new Error("Authorization did not redirect");
  return new URL(location, BASE_URL);
}

function decide(page: URL, accept: boolean, cookie: string): Promise<Response> {
  return postJson("/oauth2/consent", { accept, oauth_query: page.search.slice(1) }, cookie);
}

async function issueCode(clientId: string, cookie: string): Promise<string> {
  const page = await authorize(clientId, cookie);
  const direct = page.searchParams.get("code");
  if (direct) return direct;
  expect(page.pathname).toBe("/consent");
  const { url } = (await (await decide(page, true, cookie)).json()) as { url: string };
  const code = new URL(url).searchParams.get("code");
  if (!code) throw new Error("Consent did not issue an authorization code");
  return code;
}

function requestTokens(client: TestClient, grant: Record<string, string>): Promise<Response> {
  const body = new URLSearchParams(grant);
  const headers = new Headers({ "content-type": "application/x-www-form-urlencoded" });
  if (client.secret) {
    headers.set("authorization", `Basic ${btoa(`${client.clientId}:${client.secret}`)}`);
  } else {
    body.set("client_id", client.clientId);
  }
  return request("/oauth2/token", { method: "POST", headers, body });
}

function redeem(client: TestClient, code: string): Promise<Response> {
  return requestTokens(client, {
    grant_type: "authorization_code",
    redirect_uri: REDIRECT_URI,
    code,
    code_verifier: VERIFIER,
  });
}

function refresh(client: TestClient, refreshToken: string): Promise<Response> {
  return requestTokens(client, { grant_type: "refresh_token", refresh_token: refreshToken });
}

async function issueTokens(client: TestClient, cookie: string) {
  const response = await redeem(client, await issueCode(client.clientId, cookie));
  expect(response.status).toBe(200);
  return (await response.json()) as { access_token: string; refresh_token: string };
}

async function userInfoStatus(accessToken: string): Promise<number> {
  const response = await request("/oauth2/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  return response.status;
}

async function countRows(table: string, clientId: string, accountId: string): Promise<number> {
  const total = await database
    .prepare(`SELECT count(*) AS total FROM ${table} WHERE client_id = ? AND user_id = ?`)
    .bind(clientId, accountId)
    .first<number>("total");
  return total ?? 0;
}

async function countTokens(clientId: string, accountId: string): Promise<number> {
  return (
    (await countRows("oauth_access_token", clientId, accountId)) +
    (await countRows("oauth_refresh_token", clientId, accountId))
  );
}

async function countCodes(clientId: string): Promise<number> {
  const total = await database
    .prepare(
      "SELECT count(*) AS total FROM verification WHERE json_valid(value) AND json_extract(value, '$.query.client_id') = ?",
    )
    .bind(clientId)
    .first<number>("total");
  return total ?? 0;
}

describe("Authorization for a restricted application", () => {
  test("sends an unlisted Account to the explanation and returns access_denied", async () => {
    const { clientId } = await createClient("restricted");
    const page = await authorize(clientId, memberCookie);
    expect(page.pathname).toBe(APPLICATION_ACCESS_DENIED_PATH);
    expect(page.searchParams.get("client_id")).toBe(clientId);

    const declined = (await (await decide(page, false, memberCookie)).json()) as { url: string };
    const callback = new URL(declined.url);
    expect(`${callback.origin}${callback.pathname}`).toBe(REDIRECT_URI);
    expect(callback.searchParams.get("error")).toBe("access_denied");
    expect(callback.searchParams.get("state")).toBe("access-state");
    expect(await countCodes(clientId)).toBe(0);
  });

  test("checks access when authorization resumes after sign-in", async () => {
    const { clientId } = await createClient("restricted");
    const login = await authorize(clientId, "");
    expect(login.pathname).toBe("/login");
    const response = await postJson("/sign-in/email", {
      email: "member@example.com",
      password: PASSWORD,
      oauth_query: login.search.slice(1),
    });
    const { url } = (await response.json()) as { url: string };
    expect(new URL(url, BASE_URL).pathname).toBe(APPLICATION_ACCESS_DENIED_PATH);
  });

  test("lets another Account sign in from the explanation", async () => {
    const { clientId } = await createClient("restricted");
    await addAccess(clientId, ownerId);
    const denied = await authorize(clientId, memberCookie);
    const response = await postJson("/sign-in/email", {
      email: "owner@example.com",
      password: PASSWORD,
      oauth_query: denied.search.slice(1),
    });
    const { url } = (await response.json()) as { url: string };
    expect(new URL(url, BASE_URL).pathname).toBe("/consent");
  });

  test("does not exempt the Administrator who owns the client", async () => {
    const { clientId } = await createClient("restricted");
    expect((await authorize(clientId, ownerCookie)).pathname).toBe(APPLICATION_ACCESS_DENIED_PATH);
  });

  test("answers prompt=none with an error instead of a page", async () => {
    const { clientId } = await createClient("restricted");
    const callback = await authorize(clientId, memberCookie, { prompt: "none" });
    expect(`${callback.origin}${callback.pathname}`).toBe(REDIRECT_URI);
    expect(callback.searchParams.get("error")).toBe("interaction_required");
  });

  test("cannot be approved directly with the query of the explanation page", async () => {
    const { clientId } = await createClient("restricted");
    const page = await authorize(clientId, memberCookie);
    const response = await decide(page, true, memberCookie);
    expect(response.status).toBe(403);
    expect(((await response.json()) as { code: string }).code).toBe("APPLICATION_ACCESS_DENIED");
    expect(await countRows("oauth_consent", clientId, memberId)).toBe(0);
    expect(await countCodes(clientId)).toBe(0);
  });

  test("refuses approval when access ends while the consent page is open", async () => {
    const { clientId } = await createClient("restricted");
    await addAccess(clientId, memberId);
    const page = await authorize(clientId, memberCookie);
    expect(page.pathname).toBe("/consent");
    await removeAccess(clientId, memberId);

    expect((await decide(page, true, memberCookie)).status).toBe(403);
    expect(await countRows("oauth_consent", clientId, memberId)).toBe(0);
    expect(await countCodes(clientId)).toBe(0);
  });
});

for (const authentication of ["public", "confidential"] as const) {
  describe(`Token issuance to a ${authentication} client`, () => {
    test("refuses a code whose Account is no longer listed", async () => {
      const client = await createClient("restricted", authentication);
      await addAccess(client.clientId, memberId);
      const code = await issueCode(client.clientId, memberCookie);
      await removeFromListOnly(client.clientId, memberId);

      const response = await redeem(client, code);
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: string }).error).toBe("invalid_grant");
      expect(await countTokens(client.clientId, memberId)).toBe(0);
    });

    test("refuses a refresh without rotating or adding tokens", async () => {
      const client = await createClient("restricted", authentication);
      await addAccess(client.clientId, memberId);
      const tokens = await issueTokens(client, memberCookie);
      const refreshed = await refresh(client, tokens.refresh_token);
      expect(refreshed.status).toBe(200);
      const { refresh_token: current } = (await refreshed.json()) as { refresh_token: string };
      const before = await countTokens(client.clientId, memberId);
      await removeFromListOnly(client.clientId, memberId);

      const response = await refresh(client, current);
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: string }).error).toBe("invalid_grant");
      expect(await countTokens(client.clientId, memberId)).toBe(before);
    });
  });
}

describe("Access list changes", () => {
  test("removal ends tokens and codes but keeps the Application Authorization", async () => {
    const client = await createClient("restricted");
    await addAccess(client.clientId, memberId);
    const tokens = await issueTokens(client, memberCookie);
    const pendingCode = await issueCode(client.clientId, memberCookie);
    expect(await userInfoStatus(tokens.access_token)).toBe(200);

    await removeAccess(client.clientId, memberId);
    expect(await userInfoStatus(tokens.access_token)).toBe(401);
    expect((await refresh(client, tokens.refresh_token)).status).toBe(400);
    expect((await redeem(client, pendingCode)).status).toBe(400);
    expect(await countTokens(client.clientId, memberId)).toBe(0);
    expect(await countRows("oauth_consent", client.clientId, memberId)).toBe(1);

    await addAccess(client.clientId, memberId);
    const callback = await authorize(client.clientId, memberCookie);
    expect(typeof callback.searchParams.get("code")).toBe("string");
  });

  test("restricting ends only the tokens of unlisted Accounts", async () => {
    const client = await createClient("all");
    const other = await createClient("all");
    const ownerTokens = await issueTokens(client, ownerCookie);
    const memberTokens = await issueTokens(client, memberCookie);
    const otherTokens = await issueTokens(other, memberCookie);
    await addAccess(client.clientId, ownerId);
    expect(await countAccountsLosingAccess(database, client.clientId)).toBe(1);

    await setMode(client.clientId, "restricted");
    expect(await userInfoStatus(ownerTokens.access_token)).toBe(200);
    expect(await userInfoStatus(memberTokens.access_token)).toBe(401);
    expect(await userInfoStatus(otherTokens.access_token)).toBe(200);
    expect(await countAccountsLosingAccess(database, client.clientId)).toBe(0);
  });

  test("removal changes nothing while the application is open to all Accounts", async () => {
    const client = await createClient("all");
    await addAccess(client.clientId, memberId);
    const tokens = await issueTokens(client, memberCookie);
    await removeAccess(client.clientId, memberId);
    expect(await userInfoStatus(tokens.access_token)).toBe(200);
    expect((await refresh(client, tokens.refresh_token)).status).toBe(200);
  });

  test("records every change and rolls it back when the record fails", async () => {
    const { clientId } = await createClient("restricted");
    const change = { ...mutation(clientId, "add-access"), accountId: memberId };
    await addApplicationAccessAtomically(database, change);

    let failure: unknown;
    try {
      // The reused activity ID makes the last statement fail.
      await removeApplicationAccessAtomically(database, change);
    } catch (error) {
      failure = error;
    }
    expect(failure instanceof Error).toBe(true);
    expect(await hasApplicationAccess(database, clientId, memberId)).toBe(true);

    const { results } = await database
      .prepare("SELECT action FROM oauth_client_audit WHERE client_id = ? ORDER BY action")
      .bind(clientId)
      .all<{ action: string }>();
    expect(results.map((row) => row.action)).toEqual(["add-access", "set-access-mode"]);
  });

  test("disappears with its client or Account", async () => {
    const { clientId } = await createClient("restricted");
    const leaverId = await createAccount("leaver");
    await addAccess(clientId, leaverId);
    await addAccess(clientId, memberId);
    await database.prepare("DELETE FROM user WHERE id = ?").bind(leaverId).run();
    expect(await countRows("oauth_client_access", clientId, leaverId)).toBe(0);

    await deleteOAuthClientAtomically(database, {
      clientId,
      ownerUserId: ownerId,
      audit: { ...mutation(clientId, "add-access").audit, action: "delete" },
    });
    expect(await countRows("oauth_client_access", clientId, memberId)).toBe(0);
    expect(await hasApplicationAccess(database, clientId, memberId)).toBe(false);
  });
});

describe("Access list queries", () => {
  test("pages through the list by name and finds Accounts to add", async () => {
    const { clientId } = await createClient("restricted");
    const now = Date.now();
    const accounts = Array.from({ length: 21 }, (_, index) => {
      const number = String(index + 1).padStart(2, "0");
      return { id: `listed-${number}`, name: `Listed ${number}` };
    });
    await database.batch(
      accounts.flatMap(({ id, name }) => [
        database
          .prepare(
            "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)",
          )
          .bind(id, name, `${id}@example.com`, now, now),
        database
          .prepare(
            "INSERT INTO oauth_client_access (client_id, user_id, created_at) VALUES (?, ?, ?)",
          )
          .bind(clientId, id, now),
      ]),
    );

    const first = await listApplicationAccess(database, clientId, 1);
    expect(first.totalPages).toBe(2);
    expect(first.entries.length).toBe(20);
    expect(first.entries[0]).toEqual({
      accountId: "listed-01",
      name: "Listed 01",
      email: "listed-01@example.com",
      image: null,
      addedAt: now,
    });
    const last = await listApplicationAccess(database, clientId, 9);
    expect(last.page).toBe(2);
    expect(last.entries.map((entry) => entry.accountId)).toEqual(["listed-21"]);

    const matches = await searchAccessCandidates(database, clientId, " MEMBER@ ");
    expect(matches.map(({ accountId, isListed }) => [accountId, isListed])).toEqual([
      [memberId, false],
    ]);
    expect((await searchAccessCandidates(database, clientId, "listed 07"))[0]?.isListed).toBe(true);
    expect((await searchAccessCandidates(database, clientId, "listed")).length).toBe(10);
    expect(await searchAccessCandidates(database, clientId, "%")).toEqual([]);
  });
});
