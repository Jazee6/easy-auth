/**
 * Rate-limit rows only need to outlive the longest rate-limit window (60 seconds);
 * a day keeps a wide margin.
 */
export const RATE_LIMIT_ROW_RETENTION_MS = 24 * 60 * 60 * 1000;

/**
 * A refresh token row is kept a little longer: deleting it cascades to the access
 * tokens it issued, which may still be valid for up to an hour.
 */
export const REFRESH_TOKEN_ROW_RETENTION_MS = 24 * 60 * 60 * 1000;

export interface ExpiredAuthDataPurgeResult {
  accessTokens: number;
  refreshTokens: number;
  sessions: number;
  verifications: number;
  rateLimits: number;
}

/**
 * Deletes rows Better Auth only removes lazily, when they happen to be read.
 * Runs from the daily Cron Trigger. Deleting a Session sets `session_id` to NULL
 * on OAuth tokens (ON DELETE SET NULL), so issued tokens are unaffected.
 * Expired tokens are unusable, including for reuse detection, so they go too.
 */
export async function purgeExpiredAuthData(
  database: D1Database,
  now: number,
): Promise<ExpiredAuthDataPurgeResult> {
  const [accessTokens, refreshTokens, sessions, verifications, rateLimits] = await database.batch([
    database.prepare("DELETE FROM oauth_access_token WHERE expires_at < ?").bind(now),
    database
      .prepare("DELETE FROM oauth_refresh_token WHERE expires_at < ?")
      .bind(now - REFRESH_TOKEN_ROW_RETENTION_MS),
    database.prepare("DELETE FROM session WHERE expires_at < ?").bind(now),
    database.prepare("DELETE FROM verification WHERE expires_at < ?").bind(now),
    database
      .prepare("DELETE FROM rate_limit WHERE last_request < ?")
      .bind(now - RATE_LIMIT_ROW_RETENTION_MS),
  ]);

  return {
    accessTokens: accessTokens.meta.changes,
    refreshTokens: refreshTokens.meta.changes,
    sessions: sessions.meta.changes,
    verifications: verifications.meta.changes,
    rateLimits: rateLimits.meta.changes,
  };
}
