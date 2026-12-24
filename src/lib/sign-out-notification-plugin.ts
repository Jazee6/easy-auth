import type { GenericEndpointContext } from "@better-auth/core";
import { createAuthEndpoint } from "@better-auth/core/api";
import { resolveSigningKey, signJWT, type JwtOptions } from "better-auth/plugins";
import * as v from "valibot";

const BACKCHANNEL_LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";
const LOGOUT_TOKEN_LIFETIME_SECONDS = 120;
const DELIVERY_TIMEOUT_MS = 5_000;

/** Workers Free allows 50 outgoing requests per invocation; ended Sessions may use some too. */
export const MAX_LOST_ACCESS_NOTIFICATIONS = 40;

const lostAccessSchema = v.object({
  targets: v.array(v.object({ clientId: v.string(), accountId: v.string() })),
});

export type LostAccessTarget = v.InferOutput<typeof lostAccessSchema>["targets"][number];

interface NotifiableClientRow {
  client_id: string;
  backchannel_logout_uri: string;
}

/**
 * Tells applications that an Account lost its access to them. The provider notifies them
 * itself when a Session ends, naming that Session in `sid`; losing access is not tied to one
 * Session, so these Logout Tokens carry only `sub` and end every login of the Account.
 * Each notification is attempted once, and a failure is only logged.
 */
export async function notifyLostAccess(
  ctx: GenericEndpointContext,
  database: D1Database,
  targets: LostAccessTarget[],
): Promise<void> {
  if (targets.length === 0) return;
  const { logger } = ctx.context;
  try {
    const { results: clients } = await database
      .prepare(
        `SELECT client_id, backchannel_logout_uri FROM oauth_client
         WHERE client_id IN (SELECT value FROM json_each(?))
           AND coalesce(backchannel_logout_uri, '') <> ''
           AND coalesce(disabled, 0) = 0`,
      )
      .bind(JSON.stringify([...new Set(targets.map((target) => target.clientId))]))
      .all<NotifiableClientRow>();
    const urls = new Map(clients.map((row) => [row.client_id, row.backchannel_logout_uri]));
    const notifiable = targets.filter((target) => urls.has(target.clientId));
    if (notifiable.length === 0) return;
    if (notifiable.length > MAX_LOST_ACCESS_NOTIFICATIONS) {
      logger.warn(
        `Sign-out notifications skipped: ${notifiable.length - MAX_LOST_ACCESS_NOTIFICATIONS} over the limit`,
      );
    }

    const options = ctx.context.getPlugin("jwt")?.options as JwtOptions | undefined;
    const resolvedKey = (await resolveSigningKey(ctx, options)) ?? undefined;
    const iat = Math.floor(Date.now() / 1_000);
    await Promise.all(
      notifiable.slice(0, MAX_LOST_ACCESS_NOTIFICATIONS).map(async ({ clientId, accountId }) => {
        try {
          const token = await signJWT(ctx, {
            options,
            resolvedKey,
            header: { typ: "logout+jwt" },
            payload: {
              iss: options?.jwt?.issuer ?? ctx.context.baseURL,
              aud: clientId,
              sub: accountId,
              iat,
              exp: iat + LOGOUT_TOKEN_LIFETIME_SECONDS,
              jti: crypto.randomUUID(),
              events: { [BACKCHANNEL_LOGOUT_EVENT]: {} },
            },
          });
          const response = await fetch(urls.get(clientId)!, {
            method: "POST",
            body: new URLSearchParams({ logout_token: token }),
            redirect: "manual",
            signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
          });
          await response.body?.cancel();
          if (!response.ok) {
            logger.warn(`Sign-out notification to client ${clientId} returned ${response.status}`);
          }
        } catch (error) {
          logger.warn(`Sign-out notification to client ${clientId} failed`, error);
        }
      }),
    );
  } catch (error) {
    logger.error("Sign-out notifications failed", error);
  }
}

/** Lets server functions notify through the auth instance; the endpoint has no HTTP path. */
export function createSignOutNotificationPlugin(database: D1Database) {
  return {
    id: "easy-auth-sign-out-notification",
    endpoints: {
      notifyLostApplicationAccess: createAuthEndpoint.serverOnly(
        { method: "POST", body: lostAccessSchema },
        async (ctx) => {
          await ctx.context.runInBackgroundOrAwait(
            notifyLostAccess(ctx, database, ctx.body.targets),
          );
          return ctx.json({ status: true });
        },
      ),
    },
  };
}
