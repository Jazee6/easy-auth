import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

import {
  purgeExpiredAuthData,
  RATE_LIMIT_ROW_RETENTION_MS,
  REFRESH_TOKEN_ROW_RETENTION_MS,
} from "./maintenance";

let miniflare: Miniflare;
let database: D1Database;

beforeAll(async () => {
  miniflare = new Miniflare(
    convertV4MiniflareOptions({
      compatibilityDate: "2025-09-02",
      compatibilityFlags: ["nodejs_compat"],
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      d1Databases: { DB: "easy-auth-maintenance-test" },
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

async function ids(table: string): Promise<string[]> {
  const { results } = await database
    .prepare(`SELECT id FROM ${table} ORDER BY id`)
    .all<{ id: string }>();
  return results.map((row) => row.id);
}

describe("Expired auth data purge", () => {
  test("deletes only expired tokens, Sessions, verifications and stale rate-limit rows", async () => {
    const now = Date.UTC(2030, 0, 1);
    await database.batch([
      database
        .prepare(
          "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES ('u1', 'U', 'u@example.com', 1, ?, ?)",
        )
        .bind(now, now),
      database.prepare(
        "INSERT INTO oauth_client (id, client_id, redirect_uris, user_id) VALUES ('c1', 'c1', '[]', 'u1')",
      ),
      ...[
        ["refresh-expired", now - REFRESH_TOKEN_ROW_RETENTION_MS - 1],
        ["refresh-just-expired", now - 1],
        ["refresh-live", now + 60_000],
      ].map(([id, expiresAt]) =>
        database
          .prepare(
            "INSERT INTO oauth_refresh_token (id, token, client_id, user_id, expires_at, created_at, scopes) VALUES (?1, ?1, 'c1', 'u1', ?2, ?3, '[]')",
          )
          .bind(id, expiresAt, now),
      ),
      ...[
        ["access-expired", now - 1, "refresh-live"],
        ["access-live", now + 60_000, "refresh-just-expired"],
      ].map(([id, expiresAt, refreshId]) =>
        database
          .prepare(
            "INSERT INTO oauth_access_token (id, token, client_id, user_id, refresh_id, expires_at, created_at, scopes) VALUES (?1, ?1, 'c1', 'u1', ?2, ?3, ?4, '[]')",
          )
          .bind(id, refreshId, expiresAt, now),
      ),
      ...[
        ["session-expired", now - 1],
        ["session-live", now + 60_000],
      ].map(([id, expiresAt]) =>
        database
          .prepare(
            "INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id) VALUES (?, ?, ?, ?, ?, 'u1')",
          )
          .bind(id, expiresAt, `token-${id}`, now, now),
      ),
      ...[
        ["verification-expired", now - 1],
        ["verification-live", now + 60_000],
      ].map(([id, expiresAt]) =>
        database
          .prepare(
            "INSERT INTO verification (id, identifier, value, expires_at, created_at, updated_at) VALUES (?, ?, 'v', ?, ?, ?)",
          )
          .bind(id, `identifier-${id}`, expiresAt, now, now),
      ),
      ...[
        ["rate-limit-stale", now - RATE_LIMIT_ROW_RETENTION_MS - 1],
        ["rate-limit-recent", now - 60_000],
      ].map(([id, lastRequest]) =>
        database
          .prepare("INSERT INTO rate_limit (id, key, count, last_request) VALUES (?, ?, 1, ?)")
          .bind(id, `key-${id}`, lastRequest),
      ),
    ]);

    expect(await purgeExpiredAuthData(database, now)).toEqual({
      accessTokens: 1,
      refreshTokens: 1,
      sessions: 1,
      verifications: 1,
      rateLimits: 1,
    });
    expect(await ids("oauth_access_token")).toEqual(["access-live"]);
    expect(await ids("oauth_refresh_token")).toEqual(["refresh-just-expired", "refresh-live"]);
    expect(await ids("session")).toEqual(["session-live"]);
    expect(await ids("verification")).toEqual(["verification-live"]);
    expect(await ids("rate_limit")).toEqual(["rate-limit-recent"]);
  });

  test("keeps the newest access token of each client in a live Session", async () => {
    const now = Date.UTC(2031, 0, 1);
    const expired = now - REFRESH_TOKEN_ROW_RETENTION_MS - 1;
    await database.batch([
      database.prepare("DELETE FROM oauth_access_token"),
      database.prepare("DELETE FROM oauth_refresh_token"),
      database.prepare("DELETE FROM session"),
      database.prepare(
        "INSERT INTO oauth_client (id, client_id, redirect_uris, user_id) VALUES ('c2', 'c2', '[]', 'u1')",
      ),
      ...[
        ["live", now + 60_000],
        ["ended", now - 1],
      ].map(([id, expiresAt]) =>
        database
          .prepare(
            "INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id) VALUES (?1, ?2, ?1, ?3, ?3, 'u1')",
          )
          .bind(id, expiresAt, now),
      ),
      ...["refresh-kept", "refresh-old"].map((id) =>
        database
          .prepare(
            "INSERT INTO oauth_refresh_token (id, token, client_id, session_id, user_id, expires_at, created_at, scopes) VALUES (?1, ?1, 'c1', 'live', 'u1', ?2, ?2, '[]')",
          )
          .bind(id, expired),
      ),
      ...(
        [
          ["c1-old", "c1", "live", "refresh-old", expired - 1],
          ["c1-newest", "c1", "live", "refresh-kept", expired],
          ["c2-only", "c2", "live", null, expired],
          ["c2-ended", "c2", "ended", null, expired],
        ] as const
      ).map(([id, clientId, sessionId, refreshId, createdAt]) =>
        database
          .prepare(
            "INSERT INTO oauth_access_token (id, token, client_id, session_id, user_id, refresh_id, expires_at, created_at, scopes) VALUES (?1, ?1, ?2, ?3, 'u1', ?4, ?5, ?6, '[]')",
          )
          .bind(id, clientId, sessionId, refreshId, expired, createdAt),
      ),
    ]);

    await purgeExpiredAuthData(database, now);
    expect(await ids("oauth_access_token")).toEqual(["c1-newest", "c2-only"]);
    expect(await ids("oauth_refresh_token")).toEqual(["refresh-kept"]);

    await database.prepare("DELETE FROM session").run();
    await purgeExpiredAuthData(database, now);
    expect(await ids("oauth_access_token")).toEqual([]);
    expect(await ids("oauth_refresh_token")).toEqual([]);
  });
});
