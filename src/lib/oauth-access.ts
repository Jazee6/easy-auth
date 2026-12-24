import { escapeLikePattern } from "./sql";

export const APPLICATION_ACCESS_DENIED_PATH = "/access-denied";
export const APPLICATION_ACCESS_PAGE_SIZE = 20;
export const ACCESS_CANDIDATE_LIMIT = 10;

export const applicationAccessModes = ["all", "restricted"] as const;
export type ApplicationAccessMode = (typeof applicationAccessModes)[number];

export interface ApplicationAccessAccount {
  accountId: string;
  name: string;
  email: string;
  image: string | null;
}

export interface ApplicationAccessEntry extends ApplicationAccessAccount {
  addedAt: number;
}

export interface ApplicationAccessCandidate extends ApplicationAccessAccount {
  isListed: boolean;
}

export interface ApplicationAccessList {
  entries: ApplicationAccessEntry[];
  page: number;
  totalPages: number;
}

/**
 * Whether the client's owner lets this Account use the application. Always reads D1, so
 * a change applies to the next request, and an unknown client is never allowed.
 */
export async function hasApplicationAccess(
  database: D1Database,
  clientId: string,
  accountId: string,
): Promise<boolean> {
  const allowed = await database
    .prepare(
      `SELECT access_mode = 'all' OR EXISTS (
        SELECT 1 FROM oauth_client_access
        WHERE oauth_client_access.client_id = oauth_client.client_id AND user_id = ?
      ) AS allowed
      FROM oauth_client
      WHERE client_id = ?`,
    )
    .bind(accountId, clientId)
    .first<number>("allowed");
  return allowed === 1;
}

/** Accounts outside the list that hold a usable token, so restricting access cuts them off. */
export async function countAccountsLosingAccess(
  database: D1Database,
  clientId: string,
  now = Date.now(),
): Promise<number> {
  const total = await database
    .prepare(
      `SELECT count(*) AS total FROM (
        SELECT user_id FROM oauth_access_token
        WHERE client_id = ?1 AND expires_at > ?2 AND revoked IS NULL
        UNION
        SELECT user_id FROM oauth_refresh_token
        WHERE client_id = ?1 AND expires_at > ?2 AND revoked IS NULL
      )
      WHERE user_id IS NOT NULL
        AND user_id NOT IN (SELECT user_id FROM oauth_client_access WHERE client_id = ?1)`,
    )
    .bind(clientId, now)
    .first<number>("total");
  return total ?? 0;
}

export async function listApplicationAccess(
  database: D1Database,
  clientId: string,
  requestedPage: number,
): Promise<ApplicationAccessList> {
  const total = await database
    .prepare("SELECT count(*) AS total FROM oauth_client_access WHERE client_id = ?")
    .bind(clientId)
    .first<number>("total");
  const totalPages = Math.ceil((total ?? 0) / APPLICATION_ACCESS_PAGE_SIZE);
  const page = Math.min(requestedPage, Math.max(totalPages, 1));
  const { results } = await database
    .prepare(
      `SELECT user.id AS accountId, user.name, user.email, user.image,
        oauth_client_access.created_at AS addedAt
      FROM oauth_client_access
      INNER JOIN user ON user.id = oauth_client_access.user_id
      WHERE oauth_client_access.client_id = ?
      ORDER BY lower(user.name), user.id
      LIMIT ? OFFSET ?`,
    )
    .bind(clientId, APPLICATION_ACCESS_PAGE_SIZE, (page - 1) * APPLICATION_ACCESS_PAGE_SIZE)
    .all<ApplicationAccessEntry>();
  return { entries: results, page, totalPages };
}

/** Finds Accounts by name or login email to put on the list. */
export async function searchAccessCandidates(
  database: D1Database,
  clientId: string,
  query: string,
): Promise<ApplicationAccessCandidate[]> {
  const term = `%${escapeLikePattern(query.trim().toLowerCase())}%`;
  const { results } = await database
    .prepare(
      `SELECT id AS accountId, name, email, image, EXISTS (
        SELECT 1 FROM oauth_client_access WHERE client_id = ?1 AND user_id = user.id
      ) AS isListed
      FROM user
      WHERE lower(name) LIKE ?2 ESCAPE '\\' OR lower(email) LIKE ?2 ESCAPE '\\'
      ORDER BY lower(name), id
      LIMIT ?3`,
    )
    .bind(clientId, term, ACCESS_CANDIDATE_LIMIT)
    .all<Omit<ApplicationAccessCandidate, "isListed"> & { isListed: number }>();
  return results.map((account) => ({ ...account, isListed: account.isListed === 1 }));
}
