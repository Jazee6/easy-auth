import { APIError } from "@better-auth/core/error";
import { createAuthEndpoint } from "@better-auth/core/api";
import { constantTimeEqual } from "better-auth/crypto";

import { administratorExpression } from "./admin-accounts";
import { SETUP_ERROR_CODES, setupAdministratorSchema } from "./setup-policy";

export const SETUP_ADMINISTRATOR_PATH = "/setup/administrator";

/** Setup exists only while a token is configured and the Identity Domain has no Administrator. */
export async function isSetupAvailable(
  database: D1Database,
  setupToken: string | undefined,
): Promise<boolean> {
  if (!setupToken?.trim()) return false;
  const administrator = await database
    .prepare(`SELECT 1 FROM user WHERE ${administratorExpression} LIMIT 1`)
    .first();
  return administrator === null;
}

/**
 * Creates the first Administrator for whoever holds the deployment's SETUP_TOKEN.
 * It always creates a new Account and never promotes an existing one: a visitor may
 * have registered the operator's email with a password of their own (see ADR-0007).
 */
export function createSetupPlugin(database: D1Database, setupToken: string | undefined) {
  const expectedToken = setupToken?.trim();

  return {
    id: "easy-auth-setup",
    endpoints: {
      setupAdministrator: createAuthEndpoint(
        SETUP_ADMINISTRATOR_PATH,
        { method: "POST", body: setupAdministratorSchema },
        async (ctx) => {
          const unavailable = () =>
            APIError.from("NOT_FOUND", {
              code: SETUP_ERROR_CODES.unavailable,
              message: "Setup is not available",
            });

          if (!expectedToken) throw unavailable();
          const { token, name, email, password } = ctx.body;
          if (!constantTimeEqual(token, expectedToken)) {
            throw APIError.from("FORBIDDEN", {
              code: SETUP_ERROR_CODES.invalidToken,
              message: "Invalid setup token",
            });
          }
          if (!(await isSetupAvailable(database, expectedToken))) throw unavailable();

          const passwordHash = await ctx.context.password.hash(password);
          const userId = crypto.randomUUID();
          const now = Date.now();
          // Both conditions live in the statement, so concurrent requests create one Administrator.
          const [created] = await database.batch([
            database
              .prepare(
                `INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at)
                 SELECT ?, ?, ?, 1, 'admin', ?, ?
                 WHERE NOT EXISTS (SELECT 1 FROM user WHERE ${administratorExpression} OR email = ?)`,
              )
              .bind(userId, name, email, now, now, email),
            database
              .prepare(
                `INSERT INTO account
                   (id, account_id, provider_id, user_id, password, created_at, updated_at)
                 SELECT ?, ?, 'credential', ?, ?, ?, ?
                 WHERE EXISTS (SELECT 1 FROM user WHERE id = ?)`,
              )
              .bind(crypto.randomUUID(), userId, userId, passwordHash, now, now, userId),
          ]);

          if (!created.meta.changes) {
            if (!(await isSetupAvailable(database, expectedToken))) throw unavailable();
            throw APIError.from("CONFLICT", {
              code: SETUP_ERROR_CODES.emailTaken,
              message: "An account already uses this email",
            });
          }

          return ctx.json({ status: true });
        },
      ),
    },
  };
}
