/** The project's own deployment, the only instance that presents the product landing page. */
export const OFFICIAL_SITE_URL = "https://account.vuiki.com";

export function isOfficialInstance(baseUrl: string): boolean {
  return new URL(baseUrl).origin === new URL(OFFICIAL_SITE_URL).origin;
}
