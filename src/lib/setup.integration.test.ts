import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

import type { AuthEnvironment } from "./auth-environment";
import { createEasyAuth } from "./auth-factory";

const BASE_URL = "http://easy-auth.test";
const SETUP_TOKEN = "setup-integration-token-at-least-32-chars";
const PASSWORD = "setup-integration-password";

let miniflare: Miniflare;
let database: D1Database;

beforeAll(async () => {
  miniflare = new Miniflare(
    convertV4MiniflareOptions({
      compatibilityDate: "2025-09-02",
      compatibilityFlags: ["nodejs_compat"],
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      d1Databases: { DB: "easy-auth-setup-test" },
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
});

afterAll(async () => {
  await miniflare.dispose();
});

beforeEach(async () => {
  await database.batch([
    database.prepare("DELETE FROM user"),
    database.prepare("DELETE FROM rate_limit"),
  ]);
});

function createInstance(overrides: Partial<AuthEnvironment> = {}) {
  const auth = createEasyAuth({
    environment: {
      DB: database,
      BETTER_AUTH_URL: BASE_URL,
      BETTER_AUTH_SECRET: "setup-integration-test-secret-32-chars",
      SETUP_TOKEN,
      ...overrides,
    },
    sendAuthEmail: async () => {},
    captchaEnabled: false,
    tanstackCookiesEnabled: false,
  });

  return async (path: string, body: unknown) => {
    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE_URL },
        body: JSON.stringify(body),
      }),
    );
    const payload = (await response.json().catch(() => null)) as { code?: string } | null;
    return { status: response.status, code: payload?.code };
  };
}

const administrator = {
  token: SETUP_TOKEN,
  name: "Operator",
  email: "Operator@Example.com",
  password: PASSWORD,
};

async function countAccounts(): Promise<number> {
  return (await database.prepare("SELECT count(*) AS total FROM user").first<number>("total")) ?? 0;
}

describe("First Administrator setup", () => {
  test("creates a verified Administrator who can sign in, once", async () => {
    const post = createInstance();
    expect((await post("/setup/administrator", administrator)).status).toBe(200);

    expect(await database.prepare("SELECT email, email_verified, role FROM user").first()).toEqual({
      email: "operator@example.com",
      email_verified: 1,
      role: "admin",
    });
    const signIn = await post("/sign-in/email", {
      email: "operator@example.com",
      password: PASSWORD,
    });
    expect(signIn.status).toBe(200);

    expect(
      await post("/setup/administrator", { ...administrator, email: "second@example.com" }),
    ).toEqual({ status: 404, code: "SETUP_UNAVAILABLE" });
    expect(await countAccounts()).toBe(1);
  });

  test("creates one Administrator when requests race", async () => {
    const post = createInstance();
    const results = await Promise.all(
      ["a", "b", "c"].map((slug) =>
        post("/setup/administrator", { ...administrator, email: `${slug}@example.com` }),
      ),
    );
    expect(results.filter((result) => result.status === 200).length).toBe(1);
    expect(await countAccounts()).toBe(1);
  });

  test("requires the configured token", async () => {
    expect(
      await createInstance()("/setup/administrator", { ...administrator, token: "wrong" }),
    ).toEqual({ status: 403, code: "INVALID_SETUP_TOKEN" });
    for (const configured of [undefined, "", " "]) {
      expect(
        await createInstance({ SETUP_TOKEN: configured })("/setup/administrator", {
          ...administrator,
          token: configured?.trim() || "anything",
        }),
      ).toEqual({ status: 404, code: "SETUP_UNAVAILABLE" });
    }
    expect(await countAccounts()).toBe(0);
  });

  test("never promotes an Account that a visitor registered with the operator's email", async () => {
    const post = createInstance();
    await post("/sign-up/email", {
      name: "Visitor",
      email: "operator@example.com",
      password: "visitor-password",
    });

    expect(await post("/setup/administrator", administrator)).toEqual({
      status: 409,
      code: "SETUP_EMAIL_TAKEN",
    });
    expect(await database.prepare("SELECT role FROM user").first<string>("role")).toBe("user");
  });

  test("limits token guesses", async () => {
    const post = createInstance();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const result = await post("/setup/administrator", { ...administrator, token: "wrong" });
      statuses.push(result.status);
    }
    expect(statuses).toEqual([403, 403, 403, 403, 403, 429]);
  });
});

describe("Closed registration", () => {
  test("rejects new Accounts but still allows setup and existing sign-ins", async () => {
    const post = createInstance({ REGISTRATION: "closed" });
    const signUp = { name: "New", email: "new@example.com", password: PASSWORD };
    expect(await post("/sign-up/email", signUp)).toEqual({
      status: 400,
      code: "EMAIL_PASSWORD_SIGN_UP_DISABLED",
    });
    expect(await countAccounts()).toBe(0);

    expect((await post("/setup/administrator", administrator)).status).toBe(200);
    const signIn = await post("/sign-in/email", {
      email: administrator.email,
      password: PASSWORD,
    });
    expect(signIn.status).toBe(200);
  });
});

describe("Optional external identity providers", () => {
  test("offers only the providers with credentials", async () => {
    const post = createInstance({
      GITHUB_CLIENT_ID: "github-integration-client",
      GITHUB_CLIENT_SECRET: "github-integration-secret",
    });
    const signIn = (provider: string) =>
      post("/sign-in/social", { provider, callbackURL: "/profile", disableRedirect: true });

    expect((await signIn("github")).status).toBe(200);
    expect(await signIn("google")).toEqual({ status: 404, code: "PROVIDER_NOT_FOUND" });
  });
});
