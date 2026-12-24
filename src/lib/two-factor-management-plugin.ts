import { APIError } from "@better-auth/core/error";
import { createAuthMiddleware } from "@better-auth/core/api";
import { getAuthoritativeSessionFromCtx } from "better-auth/api";

import { isSuccessfulEndpointResult } from "./endpoint-result";
import {
  TWO_FACTOR_ALREADY_ENABLED,
  TWO_FACTOR_NOT_ENABLED,
  TWO_FACTOR_SESSION_FRESH_AGE_MS,
  TWO_FACTOR_SESSION_NOT_FRESH,
} from "./two-factor-management";

const TWO_FACTOR_ENABLE_PATH = "/two-factor/enable";
const TWO_FACTOR_DISABLE_PATH = "/two-factor/disable";
const TWO_FACTOR_VERIFY_TOTP_PATH = "/two-factor/verify-totp";

interface TwoFactorStateRow {
  enabled: number;
  verified: number | null;
}

interface SessionStateRow {
  created_at: number;
}

interface TwoFactorCleanupOperation {
  action: "enable" | "disable";
  accountId: string;
}

interface EasyAuthTwoFactorContext {
  easyAuthTwoFactorOperation?: TwoFactorCleanupOperation;
  returned?: unknown;
  newSession?: {
    session: { id: string; userId: string };
    user: { id: string };
  } | null;
  logger: { error(message: string, context?: unknown): void };
}

export interface TwoFactorCleanupFailureEvent {
  code: "TWO_FACTOR_SECURITY_CLEANUP_FAILED";
  operation: "enable" | "disable";
  accountId: string;
}

export interface TwoFactorManagementPluginOptions {
  onCleanupFailure?: (event: TwoFactorCleanupFailureEvent) => void;
}

function isManagementPath(path?: string): boolean {
  return (
    path === TWO_FACTOR_ENABLE_PATH ||
    path === TWO_FACTOR_DISABLE_PATH ||
    path === TWO_FACTOR_VERIFY_TOTP_PATH
  );
}

async function readTwoFactorState(
  database: D1Database,
  accountId: string,
): Promise<TwoFactorStateRow | null> {
  return database
    .prepare(
      `SELECT
        coalesce(user.two_factor_enabled, 0) AS enabled,
        two_factor.verified
      FROM user
      LEFT JOIN two_factor ON two_factor.user_id = user.id
      WHERE user.id = ?`,
    )
    .bind(accountId)
    .first<TwoFactorStateRow>();
}

async function assertFreshSession(
  database: D1Database,
  accountId: string,
  sessionId: string,
): Promise<void> {
  const session = await database
    .prepare("SELECT created_at FROM session WHERE id = ? AND user_id = ? AND expires_at > ?")
    .bind(sessionId, accountId, Date.now())
    .first<SessionStateRow>();

  if (!session || Date.now() - session.created_at >= TWO_FACTOR_SESSION_FRESH_AGE_MS) {
    throw APIError.from("FORBIDDEN", TWO_FACTOR_SESSION_NOT_FRESH);
  }
}

function reportCleanupFailure(
  context: EasyAuthTwoFactorContext,
  options: TwoFactorManagementPluginOptions,
  operation: TwoFactorCleanupOperation,
): void {
  const event: TwoFactorCleanupFailureEvent = {
    code: "TWO_FACTOR_SECURITY_CLEANUP_FAILED",
    operation: operation.action,
    accountId: operation.accountId,
  };

  try {
    if (options.onCleanupFailure) options.onCleanupFailure(event);
    else context.logger.error("Two-Factor security cleanup failed", event);
  } catch {
    // Diagnostics must not change an already-authoritative Two-Factor mutation.
  }
}

async function responseWithCleanupWarning(ctx: {
  context: EasyAuthTwoFactorContext;
  json(value: unknown): unknown;
}): Promise<unknown> {
  const returned = ctx.context.returned;
  try {
    if (returned instanceof Response) {
      const payload = (await returned.clone().json()) as Record<string, unknown>;
      return ctx.json({ ...payload, securityCleanupRequired: true });
    }
    if (typeof returned === "object" && returned !== null) {
      return ctx.json({
        ...(returned as Record<string, unknown>),
        securityCleanupRequired: true,
      });
    }
  } catch {
    // The stable warning must survive an unexpected successful response shape.
  }
  return ctx.json({ status: true, securityCleanupRequired: true });
}

/** Below the adapter's 100-row reads and D1's 100 bound parameters. */
const SESSION_DELETE_BATCH_SIZE = 50;

/** Deletes through Better Auth so its hooks revoke tokens and notify applications. */
async function cleanupOtherSessions(
  database: D1Database,
  internalAdapter: { deleteSessions(tokens: string[]): Promise<void> },
  accountId: string,
  currentSessionId: string,
): Promise<boolean> {
  try {
    const { results } = await database
      .prepare("SELECT token FROM session WHERE user_id = ? AND id <> ?")
      .bind(accountId, currentSessionId)
      .all<{ token: string }>();
    const tokens = results.map((row) => row.token);
    for (let start = 0; start < tokens.length; start += SESSION_DELETE_BATCH_SIZE) {
      await internalAdapter.deleteSessions(tokens.slice(start, start + SESSION_DELETE_BATCH_SIZE));
    }
    const residue = await database
      .prepare("SELECT count(*) AS count FROM session WHERE user_id = ? AND id <> ?")
      .bind(accountId, currentSessionId)
      .first<number>("count");
    return (residue ?? 0) === 0;
  } catch {
    return false;
  }
}

async function cleanupTrustedDevices(database: D1Database, accountId: string): Promise<boolean> {
  try {
    await database
      .prepare("DELETE FROM verification WHERE identifier GLOB 'trust-device-*' AND value = ?")
      .bind(accountId)
      .run();
    const residue = await database
      .prepare(
        "SELECT count(*) AS count FROM verification WHERE identifier GLOB 'trust-device-*' AND value = ?",
      )
      .bind(accountId)
      .first<number>("count");
    return (residue ?? 0) === 0;
  } catch {
    return false;
  }
}

export function createTwoFactorManagementPlugin(
  database: D1Database,
  options: TwoFactorManagementPluginOptions = {},
) {
  return {
    id: "easy-auth-two-factor-management",
    hooks: {
      before: [
        {
          matcher(ctx: { path?: string }) {
            return isManagementPath(ctx.path);
          },
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getAuthoritativeSessionFromCtx(ctx);
            if (!session) return;

            const state = await readTwoFactorState(database, session.user.id);
            if (!state) return;

            if (ctx.path === TWO_FACTOR_ENABLE_PATH) {
              if (state.enabled === 1) {
                throw APIError.from("CONFLICT", TWO_FACTOR_ALREADY_ENABLED);
              }
              return;
            }

            const context = ctx.context as typeof ctx.context & EasyAuthTwoFactorContext;
            if (ctx.path === TWO_FACTOR_DISABLE_PATH) {
              if (state.enabled !== 1) {
                throw APIError.from("CONFLICT", TWO_FACTOR_NOT_ENABLED);
              }
              await assertFreshSession(database, session.user.id, session.session.id);
              context.easyAuthTwoFactorOperation = {
                action: "disable",
                accountId: session.user.id,
              };
              return;
            }

            if (state.enabled !== 1 && state.verified === 0) {
              context.easyAuthTwoFactorOperation = {
                action: "enable",
                accountId: session.user.id,
              };
            }
          }),
        },
      ],
      after: [
        {
          matcher(ctx: { path?: string }) {
            return ctx.path === TWO_FACTOR_DISABLE_PATH || ctx.path === TWO_FACTOR_VERIFY_TOTP_PATH;
          },
          handler: createAuthMiddleware(async (ctx) => {
            const context = ctx.context as typeof ctx.context & EasyAuthTwoFactorContext;
            const operation = context.easyAuthTwoFactorOperation;
            if (!operation || !isSuccessfulEndpointResult(context.returned)) return;

            try {
              const state = await readTwoFactorState(database, operation.accountId);
              const transitionCompleted =
                operation.action === "enable" ? state?.enabled === 1 : state?.enabled === 0;
              if (!transitionCompleted) return;

              const current = context.newSession;
              if (!current || current.user.id !== operation.accountId) {
                throw new Error("Authoritative Session rotation was not observed");
              }

              const trustedDevicesCleared =
                operation.action === "enable" ||
                (await cleanupTrustedDevices(database, operation.accountId));
              const otherSessionsCleared = await cleanupOtherSessions(
                database,
                ctx.context.internalAdapter,
                operation.accountId,
                current.session.id,
              );
              if (!trustedDevicesCleared || !otherSessionsCleared) {
                throw new Error("Security state remains after cleanup");
              }
            } catch {
              reportCleanupFailure(context, options, operation);
              return responseWithCleanupWarning(ctx);
            }
          }),
        },
      ],
    },
  };
}
