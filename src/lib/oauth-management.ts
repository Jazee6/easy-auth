import type { ApplicationAccessMode } from "./oauth-access";

export interface OAuthClientAuditWrite {
  id: string;
  actorUserId: string;
  clientName: string;
  action:
    | "update"
    | "disable"
    | "enable"
    | "rotate-secret"
    | "set-access-mode"
    | "add-access"
    | "remove-access"
    | "delete";
  summary: string;
  createdAt: number;
}

interface OwnedOAuthClientMutation {
  clientId: string;
  ownerUserId: string;
  audit: OAuthClientAuditWrite;
}

function auditStatement(
  database: D1Database,
  mutation: OwnedOAuthClientMutation,
): D1PreparedStatement {
  return database
    .prepare(
      "INSERT INTO oauth_client_audit (id, actor_user_id, owner_user_id, client_id, client_name, action, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      mutation.audit.id,
      mutation.audit.actorUserId,
      mutation.ownerUserId,
      mutation.clientId,
      mutation.audit.clientName,
      mutation.audit.action,
      mutation.audit.summary,
      mutation.audit.createdAt,
    );
}

export async function updateOAuthClientAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation & {
    name: string;
    redirectUris: string[];
    postLogoutRedirectUris: string[];
    signOutNotificationUrl: string | null;
  },
): Promise<void> {
  await database.batch([
    database
      .prepare(
        "UPDATE oauth_client SET name = ?, redirect_uris = ?, post_logout_redirect_uris = ?, backchannel_logout_uri = ?, updated_at = ? WHERE client_id = ? AND user_id = ?",
      )
      .bind(
        mutation.name,
        JSON.stringify(mutation.redirectUris),
        mutation.postLogoutRedirectUris.length > 0
          ? JSON.stringify(mutation.postLogoutRedirectUris)
          : null,
        mutation.signOutNotificationUrl,
        mutation.audit.createdAt,
        mutation.clientId,
        mutation.ownerUserId,
      ),
    auditStatement(database, mutation),
  ]);
}

export async function setOAuthClientDisabledAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation & { disabled: boolean },
): Promise<void> {
  await database.batch([
    database
      .prepare(
        "UPDATE oauth_client SET disabled = ?, updated_at = ? WHERE client_id = ? AND user_id = ?",
      )
      .bind(
        mutation.disabled ? 1 : 0,
        mutation.audit.createdAt,
        mutation.clientId,
        mutation.ownerUserId,
      ),
    auditStatement(database, mutation),
  ]);
}

/**
 * Removes the codes and tokens of every Account the client's current access rules leave out.
 * Application Authorizations stay: only the Account itself withdraws that decision.
 */
function deleteTokensWithoutAccess(database: D1Database, clientId: string): D1PreparedStatement[] {
  const isRestricted =
    "EXISTS (SELECT 1 FROM oauth_client WHERE client_id = ?1 AND access_mode = 'restricted')";
  const listed = "(SELECT user_id FROM oauth_client_access WHERE client_id = ?1)";
  return [
    `DELETE FROM verification WHERE json_valid(value) AND json_extract(value, '$.type') = 'authorization_code' AND json_extract(value, '$.query.client_id') = ?1 AND json_extract(value, '$.userId') NOT IN ${listed} AND ${isRestricted}`,
    `DELETE FROM oauth_access_token WHERE client_id = ?1 AND user_id NOT IN ${listed} AND ${isRestricted}`,
    `DELETE FROM oauth_refresh_token WHERE client_id = ?1 AND user_id NOT IN ${listed} AND ${isRestricted}`,
  ].map((statement) => database.prepare(statement).bind(clientId));
}

/**
 * Selects the Accounts that authorized the client and that its current access rules leave
 * out. Accounts still holding tokens come first: they are the likeliest to be signed in.
 */
function selectAccountsWithoutAccess(
  database: D1Database,
  clientId: string,
  accountId: string | null = null,
): D1PreparedStatement {
  const holdsToken = (table: string) =>
    `EXISTS (SELECT 1 FROM ${table} WHERE client_id = ?1 AND user_id = oauth_consent.user_id)`;
  return database
    .prepare(
      `SELECT user_id FROM oauth_consent
       WHERE client_id = ?1 AND (?2 IS NULL OR user_id = ?2)
         AND user_id NOT IN (SELECT user_id FROM oauth_client_access WHERE client_id = ?1)
         AND EXISTS (SELECT 1 FROM oauth_client WHERE client_id = ?1 AND access_mode = 'restricted')
       GROUP BY user_id
       ORDER BY (${holdsToken("oauth_access_token")} OR ${holdsToken("oauth_refresh_token")}) DESC`,
    )
    .bind(clientId, accountId);
}

function toAccountIds(result: D1Result): string[] {
  return (result.results as { user_id: string }[]).map((row) => row.user_id);
}

/** Returns the Accounts that authorized the client and just lost access to it. */
export async function setApplicationAccessModeAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation & { accessMode: ApplicationAccessMode },
): Promise<string[]> {
  const [, withoutAccess] = await database.batch([
    database
      .prepare(
        "UPDATE oauth_client SET access_mode = ?, updated_at = ? WHERE client_id = ? AND user_id = ?",
      )
      .bind(mutation.accessMode, mutation.audit.createdAt, mutation.clientId, mutation.ownerUserId),
    selectAccountsWithoutAccess(database, mutation.clientId),
    ...deleteTokensWithoutAccess(database, mutation.clientId),
    auditStatement(database, mutation),
  ]);
  return toAccountIds(withoutAccess);
}

export async function addApplicationAccessAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation & { accountId: string },
): Promise<void> {
  await database.batch([
    database
      .prepare(
        "INSERT INTO oauth_client_access (client_id, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
      )
      .bind(mutation.clientId, mutation.accountId, mutation.audit.createdAt),
    auditStatement(database, mutation),
  ]);
}

/** Returns the Account if it authorized the client and just lost access to it. */
export async function removeApplicationAccessAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation & { accountId: string },
): Promise<string[]> {
  const [, withoutAccess] = await database.batch([
    database
      .prepare("DELETE FROM oauth_client_access WHERE client_id = ? AND user_id = ?")
      .bind(mutation.clientId, mutation.accountId),
    selectAccountsWithoutAccess(database, mutation.clientId, mutation.accountId),
    ...deleteTokensWithoutAccess(database, mutation.clientId),
    auditStatement(database, mutation),
  ]);
  return toAccountIds(withoutAccess);
}

export const OAUTH_CLIENT_SECRET_PREFIX = "ea_cs_";

/**
 * Mirrors the oauth-provider `storeClientSecret: "hashed"` format: an unpadded
 * base64url SHA-256 digest of the secret without its prefix.
 */
async function hashOAuthClientSecret(rawSecret: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawSecret)),
  );
  return btoa(String.fromCharCode(...digest))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function rotateOAuthClientSecretAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation,
): Promise<string> {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const rawSecret = Array.from(random, (value) => value.toString(16).padStart(2, "0")).join("");
  await database.batch([
    database
      .prepare(
        "UPDATE oauth_client SET client_secret = ?, updated_at = ? WHERE client_id = ? AND user_id = ?",
      )
      .bind(
        await hashOAuthClientSecret(rawSecret),
        mutation.audit.createdAt,
        mutation.clientId,
        mutation.ownerUserId,
      ),
    auditStatement(database, mutation),
  ]);
  return `${OAUTH_CLIENT_SECRET_PREFIX}${rawSecret}`;
}

export async function deleteOAuthClientAtomically(
  database: D1Database,
  mutation: OwnedOAuthClientMutation,
): Promise<void> {
  await database.batch([
    auditStatement(database, mutation),
    database
      .prepare(
        "DELETE FROM verification WHERE json_valid(value) AND json_extract(value, '$.type') = 'authorization_code' AND json_extract(value, '$.query.client_id') = ?",
      )
      .bind(mutation.clientId),
    database.prepare("DELETE FROM oauth_access_token WHERE client_id = ?").bind(mutation.clientId),
    database.prepare("DELETE FROM oauth_refresh_token WHERE client_id = ?").bind(mutation.clientId),
    database.prepare("DELETE FROM oauth_consent WHERE client_id = ?").bind(mutation.clientId),
    database
      .prepare("DELETE FROM oauth_client_resource WHERE client_id = ?")
      .bind(mutation.clientId),
    database.prepare("DELETE FROM oauth_client_access WHERE client_id = ?").bind(mutation.clientId),
    database
      .prepare("DELETE FROM oauth_client WHERE client_id = ? AND user_id = ?")
      .bind(mutation.clientId, mutation.ownerUserId),
  ]);
}

export async function revokeApplicationAuthorizationAtomically(
  database: D1Database,
  input: { accountId: string; clientId: string },
): Promise<void> {
  await database.batch([
    database
      .prepare(
        "DELETE FROM verification WHERE json_valid(value) AND json_extract(value, '$.type') = 'authorization_code' AND json_extract(value, '$.userId') = ? AND json_extract(value, '$.query.client_id') = ?",
      )
      .bind(input.accountId, input.clientId),
    database
      .prepare("DELETE FROM oauth_access_token WHERE user_id = ? AND client_id = ?")
      .bind(input.accountId, input.clientId),
    database
      .prepare("DELETE FROM oauth_refresh_token WHERE user_id = ? AND client_id = ?")
      .bind(input.accountId, input.clientId),
    database
      .prepare("DELETE FROM oauth_consent WHERE user_id = ? AND client_id = ?")
      .bind(input.accountId, input.clientId),
  ]);
}
